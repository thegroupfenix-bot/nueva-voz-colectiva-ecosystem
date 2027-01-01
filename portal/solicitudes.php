<?php
declare(strict_types=1);
ini_set('display_errors','0');
umask(0077);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: private, no-store');
header('X-Robots-Tag: noindex, nofollow');
function respond(array $data, int $code=200): never {
    http_response_code($code);
    echo json_encode($data,JSON_THROW_ON_ERROR);
    exit;
}
function fail(string $message, int $code=422): never {
    global $db;
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    respond(['error'=>$message],$code);
}
function queryDb(string $sql,array $values=[]): PDOStatement {
    global $db;
    $st=$db->prepare($sql);
    $st->execute($values);
    return $st;
}
function field(string $key,int $max=100,bool $optional=false): string {
    $v=$_POST[$key]??'';
    if (!is_string($v) || ($key!=='mensaje' && $key!=='detalle' && $key!=='preguntas' && $key!=='material' && preg_match('/[\r\n]/',$v)) || strlen($v)>$max*4 || !preg_match('/^.{0,'.$max.'}$/usD',$v)
        || (!$optional && trim($v)==='') || preg_match('/[\x00-\x08\x0b-\x1f]/',str_replace("\r\n","\n",$v))) fail("Revisa el campo $key.");
    return trim($v);
}
function choice(string $key,array $list): string {
    $v=field($key);
    if (!in_array($v,$list,true)) fail("Selecciona una opción válida en $key.");
    return $v;
}
function limitRequests(string $value,int $max): void {
    $key=hash('sha256',$value);
    queryDb('DELETE FROM limits WHERE expires < ?', [time()]);
    queryDb('INSERT INTO limits VALUES (?,1,?) ON CONFLICT(id) DO UPDATE SET n=n+1',[$key,time()+900]);
    if (queryDb('SELECT n FROM limits WHERE id=?',[$key])->fetchColumn()>$max)
        fail('Demasiados intentos. Espera 15 minutos.',429);
}
try {
    if ($_SERVER['REQUEST_METHOD']!=='POST') fail('Usa POST.',405);
    if (($_SERVER['HTTP_X_NVC']??'')!=='1' || ($_SERVER['HTTP_SEC_FETCH_SITE']??'same-origin')!=='same-origin'
        || ($_POST['website']??'')!=='' || (int)($_SERVER['CONTENT_LENGTH']??0)>(match($_POST['accion']??''){
            'cmsArchivo'=>34*1024*1024,'cmsGuardar'=>160000,
            'concursoCrear','concursoPremio','concursoInscribir','concursoEntregar'=>12*1024*1024,
            'pasaloRegistrar'=>6*1024*1024,'foto','proponer'=>500000,default=>32000})) fail('Solicitud rechazada.',403);
    $privatePath=getenv('NVC_PRIVATE') ?: dirname(__DIR__).'/nvc-private';
    $dir=realpath($privatePath);
    if (!$dir || is_link($privatePath) || preg_match('~/public_html(/|$)~i',$dir)) fail('Ruta privada no disponible.',503);
    $version=getenv('NVC_POLICY_SHA256') ?: trim(@file_get_contents($dir.'/policy.sha256') ?: '');
    $secretPath=PHP_SAPI==='cli-server' && getenv('NVC_TEST_SECRET') ? getenv('NVC_TEST_SECRET') : $dir.'/smtp.secret';
    $root=realpath($_SERVER['DOCUMENT_ROOT']);
    $policy=__DIR__.'/politica-datos.html';
    $to=getenv('NVC_TO') ?: 'info@corporacionnuevavozcolectiva.org';
    if (!$dir || !$root || str_starts_with(strtolower($dir),strtolower($root)) ||
        !filter_var($to,FILTER_VALIDATE_EMAIL) || !is_readable($dir.'/vendor/autoload.php') || !is_readable($secretPath) || !trim(file_get_contents($secretPath))
        || !is_file($policy) || !filesize($policy) || !hash_equals(hash_file('sha256',$policy),$version))
        fail('Servicio pendiente de habilitación. No se ha enviado la solicitud.',503);
    if (is_link($secretPath) || is_link($dir.'/voluntariado.sqlite') || (PHP_OS_FAMILY!=='Windows' && ((fileperms($dir)&0777)!==0700 || (fileperms($secretPath)&0777)!==0600))) fail('Revisa almacenamiento privado.',503);
    $action=field('accion');

    require $dir.'/vendor/autoload.php';
    require __DIR__.'/correo.php';
    $db=new PDO('sqlite:'.$dir.'/voluntariado.sqlite',null,null,[PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
    require __DIR__.'/esquema.php';
    if (!extension_loaded('openssl') || !is_writable($dir) || !is_writable($dir.'/voluntariado.sqlite') || !class_exists(PHPMailer\PHPMailer\PHPMailer::class))
        fail('Servicio temporalmente no disponible.',503);
    require __DIR__.'/permisos.php';
    require __DIR__.'/talentos.php';
    if ($action==='agenda42') {
        if (!queryDb("SELECT 1 FROM sqlite_master WHERE type='table' AND name='agenda42_public'")->fetchColumn()) respond(['events'=>[]]);
        respond(['events'=>queryDb("SELECT substr(a.scope,13) AS code,a.title,a.day,s.starts FROM agenda42_public p JOIN activities a ON a.id=p.activity JOIN schedules s ON s.activity=a.id WHERE a.brand='42' AND a.day>=date('now','-5 hours') AND coalesce(s.release,'')<=date('now','-5 hours') ORDER BY a.day,s.starts,a.title")->fetchAll(PDO::FETCH_ASSOC)]);
    }
    if ($action==='estado') respond(['version'=>$version,'anexo'=>$commercialHash,'skills'=>skillOptions(field('programa',3,true)==='42'?'42':'nvc')]);
    if ($action==='sesion' && empty($_COOKIE['nvc'])) respond(['active'=>false]);
    if ($action==='conectaLista') limitRequests('chat-ip:'.$_SERVER['REMOTE_ADDR'],900);
    elseif ($action!=='sesion') limitRequests('ip:'.$_SERVER['REMOTE_ADDR'],60);
    require __DIR__.'/pasalo42-endpoint.php';
    if ($action==='voces42') {
        $town=field('municipio',5,true);
        if ($town && !preg_match('/^76[0-9]{3}$/D',$town)) fail('Municipio no válido.');
        if (!queryDb("SELECT 1 FROM sqlite_master WHERE name='voces42' AND type='table'")->fetchColumn()) respond(['items'=>[]]);
        $filter=$town?' AND d.zone=?':'';
        $rows=queryDb("SELECT p.title,p.body,datetime(p.updated,'-5 hours') AS published,v.source,group_concat(substr(d.zone,2)) AS towns
            FROM voces42 v JOIN cms_posts p ON v.post=p.id JOIN cms_dest d ON d.post=p.id
            WHERE p.live=1 AND p.kind='Noticias' AND d.brand='42' AND d.zone GLOB 'M76[0-9][0-9][0-9]' $filter
            GROUP BY p.id ORDER BY p.updated DESC,p.id DESC LIMIT 30",$town?['M'.$town]:[])->fetchAll(PDO::FETCH_ASSOC);
        respond(['items'=>$rows]);
    }
    if ($action==='consultar') require __DIR__.'/credenciales.php';
    session_save_path($dir);
    session_name('nvc');
    if (!session_start(['use_strict_mode'=>1,'cookie_httponly'=>1,'cookie_secure'=>1,'cookie_samesite'=>'Strict','use_only_cookies'=>1])) fail('Sesión no disponible.',503);
    if ($action==='sesion') respond(['active'=>(($_SESSION['until']??0)>=time() && (bool)queryDb('SELECT 1 FROM users WHERE email=? AND policy=?',[$_SESSION['email'],$version])->fetchColumn())]);
    if ($action==='salir') {session_destroy(); respond(['ok'=>true]);}
    if (in_array($action,['contacto','codigo','alta','verificar'],true)) {
        $email=strtolower(field('correo',254));
        if (!filter_var($email,FILTER_VALIDATE_EMAIL)) fail('Correo inválido.');
        $login=$action==='codigo' && ($_POST['modo']??'')==='ingreso';
        if (!$login && $action!=='verificar' && (field('consentimiento')!=='si' || field('version')!==$version)) fail('Revisa y acepta la política vigente.');
        if (!$login && $action!=='verificar') {
            if (field('adulto')!=='si') fail('Registro limitado a adultos.');
            queryDb('INSERT INTO decisions(subject,purpose,accepted,policy) VALUES(?,?,1,?)',[hash('sha256',$email),$action,$version]);
        }
        if ($action==='codigo') {
            if (!empty($_SESSION['email']) && $_SESSION['email']!==$email) $_SESSION=[];
            limitRequests('mail:'.$email,3);
            $code=(string)random_int(10000000,99999999);
            unset($_SESSION['challenge']);
            if ($login && !queryDb('SELECT 1 FROM users WHERE email=?',[$email])->fetchColumn()) respond(['requested'=>true]);
            if (!sendMessage($email,"Código de acceso personal: $code. Vence en 10 minutos. No lo compartas. Si no lo solicitaste, ignora este mensaje.","codigo")) fail('No se pudo enviar el código.',503);
            $_SESSION['challenge']=[$email,password_hash($code,PASSWORD_DEFAULT),time()+600,0];
            respond($login?['requested'=>true]:['sent'=>true]);
        }
        if ($action==='verificar') {
            $c=$_SESSION['challenge']??null;
            if (!$c || $c[0]!==$email || $c[2]<time() || ++$_SESSION['challenge'][3]>5 || !password_verify(field('codigo',8),$c[1]))
                fail('Código incorrecto o vencido.');
            session_regenerate_id(true);
            $_SESSION=['email'=>$email,'until'=>time()+1800];
            $policyVersion=queryDb('SELECT policy FROM users WHERE email=?',[$email])->fetchColumn();
            respond(['verified'=>true,'exists'=>$policyVersion!==false,'renew'=>$policyVersion!==false && $policyVersion!==$version]);
        }
        $name=field('nombre',120);
        $message=field('mensaje',2000,$action==='alta');
        if ($action==='contacto') {
            limitRequests('contact:'.$email,4);
            $topic=choice('asunto',['Consulta general','Prensa','Cooperación','Programas','Patrocinio 42']);
            if ($topic==='Patrocinio 42') {
                require __DIR__.'/alianzas42.php';
                $town=field('municipio',5);
                if ($town!=='valle' && !isset(json_decode(file_get_contents(__DIR__.'/valle.json'),true)[$town])) fail('Revisa el municipio.');
                $format=choice('formato',['Degustación','Movilidad','Experiencia de marca','Difusión','Logística','Otro']);
                $db->beginTransaction();
            }
            $id=bin2hex(random_bytes(10));
            queryDb('INSERT INTO contacts(id,email,name,topic,message,policy) VALUES(?,?,?,?,?,?)',[$id,$email,$name,$topic,$message,$version]);
            if ($topic==='Patrocinio 42') {
                queryDb('INSERT INTO sponsors42(ref,town,format) VALUES(?,?,?)',[$id,$town,$format]);
                $db->commit();
                $message="$format · $town\n$message";
            }
            $sent=sendMessage($to,"Consulta $id: $topic\n$name <$email>\n$message","contacto");
            queryDb('UPDATE contacts SET notified=? WHERE id=?',[(int)$sent,$id]);
            respond(['received'=>$id,'notified'=>$sent],201);
        }
    }
    if (($_SESSION['until']??0)<time()) fail('Verifica tu correo para continuar.',401);
    $owner=$_SESSION['email'];
    if ($action==='territorios' || $action==='alta') {
        $territories=json_decode(file_get_contents(__DIR__.'/divipola.json'),true,512,JSON_THROW_ON_ERROR);
        if (count($territories)!==33 || count($territories['76']['municipios'])!==42) fail('Catálogo incompleto.',503);
        if ($action==='territorios') respond(['catalog'=>$territories]);
    }
    if ($action==='alta') {
        if ($owner!==$email) fail('Verifica el correo indicado.',403);
        $data=['nombre'=>$name,'mensaje'=>$message];
        foreach (['apellidos','telefono','pais','departamento','municipio','intereses','disponibilidad'] as $k) $data[$k]=field($k,120);
        foreach (['barrio','corregimiento','vereda','region','whatsapp'] as $k) $data[$k]=field($k,120,true);
        $data['localidad']=$data['vereda'] ?: ($data['corregimiento'] ?: $data['barrio']);
        if ($data['localidad']==='') fail('Indica barrio, corregimiento o vereda.');
        if ($data['whatsapp']!=='' && !preg_match('/^\+?[0-9]{7,15}$/D',$data['whatsapp'])) fail('Revisa WhatsApp.');
        if (!preg_match('/^\+?[0-9]{7,15}$/D',$data['telefono'])) fail('Revisa el teléfono.');
        $data['zona']=choice('zona',['Urbana','Rural']);
        $data['forma']=choice('forma',['Voluntariado','Liderazgo','Alianza institucional']);
        $dep=$data['departamento'];
        if (strtolower($data['pais'])==='colombia' ? !isset($territories[$dep]['municipios'][$data['municipio']]) : $dep!=='Exterior') fail('Revisa el territorio.');
        $join42=field('programa',3,true)==='42';
        if ($join42 && field('soy42',2,true)!=='si') fail('Confirma tu vinculación a SOMOS 42.');
        $contacts=destinations($email,$data);
        $choices=isset($_POST['anexo'])?commercialChoice($contacts):[];
        $optIn=field('comunicaciones',2,true);
        if (!in_array($optIn,['','si'],true)) fail('Revisa las preferencias.');
        $db->beginTransaction();
        $id=strtoupper(bin2hex(random_bytes(8)));
        if (!queryDb('INSERT INTO users(id,email,profile,policy) VALUES(?,?,?,?) ON CONFLICT(email) DO NOTHING',[$id,$email,json_encode($data),$version])->rowCount())
            fail('Ya existe una cuenta. Entra con tu correo.',409);
        queryDb('INSERT INTO decisions(subject,purpose,accepted,policy) VALUES(?,?,?,?)',[$id,'promociones',(int)($optIn==='si'),$version]);
        if(isset($_POST['saberes'])) saveSkills($id,$join42?'42':'nvc',$version);
        if($join42){
            queryDb('INSERT INTO memberships(user,brand,policy) VALUES(?,?,?)',[$id,'42',$version]);
            queryDb('INSERT INTO decisions(subject,purpose,accepted,policy) VALUES(?,?,1,?)',[$id,'membresia42',$version]);
        }
        if ($choices) saveChoices($id,$contacts,$choices,'alta');
        $db->commit();
        $sent=sendMessage('voluntarios@'.DOMAIN,"Nueva vinculación registrada: $id");
        sendMessage($email,"Tu registro se ha confirmado. Tu código de voluntariado es $id.",'alta');
        respond(['received'=>$id,'notified'=>$sent],201);
    }
    $user=queryDb('SELECT * FROM users WHERE email=?',[$owner])->fetch();
    if (!$user) fail('Completa tu registro.',403);
    if ($action==='actualizarPolitica') {
        if (field('version')!==$version || field('consentimiento')!=='si' || field('adulto')!=='si') fail('Confirma la política vigente.');
        $db->beginTransaction();
        queryDb('UPDATE users SET policy=? WHERE id=?',[$version,$user['id']]);
        queryDb('INSERT INTO decisions(subject,purpose,accepted,policy) VALUES(?,?,1,?)',[$user['id'],'actualizacion',$version]);
        $db->commit();
        respond(['ok'=>true]);
    }
    if ($user['policy']!==$version && $action!=='solicitud') fail('Actualiza tu autorización para continuar.',403);
    require __DIR__.'/comunidad.php';
} catch (Throwable $e) {
    fail('No se pudo confirmar la operación. Consulta el estado antes de repetirla.',503);
}
