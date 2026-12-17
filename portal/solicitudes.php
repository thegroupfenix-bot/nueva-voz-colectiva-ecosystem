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
        || ($_POST['website']??'')!=='' || (int)($_SERVER['CONTENT_LENGTH']??0)>32000) fail('Solicitud rechazada.',403);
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
    $db->exec(<<<'SQL'
PRAGMA foreign_keys=ON;
PRAGMA busy_timeout=3000;
CREATE TABLE IF NOT EXISTS deliveries(ref TEXT PRIMARY KEY,recipient TEXT,kind TEXT,status TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS decisions(id INTEGER PRIMARY KEY,subject TEXT,purpose TEXT,accepted INTEGER,policy TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS limits(id TEXT PRIMARY KEY,n INTEGER,expires INTEGER);
CREATE TABLE IF NOT EXISTS contacts(id TEXT PRIMARY KEY,email TEXT,name TEXT,topic TEXT,message TEXT,policy TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP,notified INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE,profile TEXT,policy TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP,role TEXT DEFAULT 'Voluntario',scope TEXT DEFAULT '',privacy TEXT DEFAULT 'privado');
CREATE TABLE IF NOT EXISTS programs(id TEXT PRIMARY KEY,name TEXT);
INSERT OR IGNORE INTO programs VALUES('nvc','Nueva Voz Colectiva'),('42','Somos 42, Un Solo Corazón');
CREATE TABLE IF NOT EXISTS memberships(user TEXT REFERENCES users ON DELETE CASCADE,brand TEXT REFERENCES programs,policy TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(user,brand));
CREATE TABLE IF NOT EXISTS activities(id INTEGER PRIMARY KEY,brand TEXT REFERENCES programs,title TEXT,day TEXT,scope TEXT,kind TEXT);
CREATE TABLE IF NOT EXISTS attendance(activity INTEGER REFERENCES activities,user TEXT REFERENCES users ON DELETE CASCADE,hours INTEGER,certificate TEXT UNIQUE,PRIMARY KEY(activity,user));
CREATE TABLE IF NOT EXISTS rules(id INTEGER PRIMARY KEY,brand TEXT REFERENCES programs,title TEXT,metric TEXT,minimum INTEGER,kind TEXT);
CREATE TABLE IF NOT EXISTS requests(id INTEGER PRIMARY KEY,user TEXT REFERENCES users ON DELETE CASCADE,kind TEXT,detail TEXT,status TEXT DEFAULT 'Pendiente',created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS audit(actor TEXT,action TEXT,target TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP);

SQL);
    if ($action==='estado') respond(['version'=>$version]);
    limitRequests('ip:'.$_SERVER['REMOTE_ADDR'],60);
    if ($action==='consultar') require __DIR__.'/credenciales.php';
    session_save_path($dir);
    session_name('nvc');
    session_start(['use_strict_mode'=>1,'cookie_httponly'=>1,'cookie_secure'=>1,'cookie_samesite'=>'Strict','use_only_cookies'=>1]);
    if ($action==='salir') {session_destroy(); respond(['ok'=>true]);}
    if (in_array($action,['contacto','codigo','alta','verificar'],true)) {
        $email=strtolower(field('correo',254));
        if (!filter_var($email,FILTER_VALIDATE_EMAIL)) fail('Correo inválido.');
        if ($action!=='verificar' && (field('consentimiento')!=='si' || field('version')!==$version)) fail('Revisa y acepta la política vigente.');
        if ($action!=='verificar') {
            if (field('adulto')!=='si') fail('Registro limitado a adultos.');
            queryDb('INSERT INTO decisions(subject,purpose,accepted,policy) VALUES(?,?,1,?)',[hash('sha256',$email),$action,$version]);
        }
        if ($action==='codigo') {
            if (!empty($_SESSION['email']) && $_SESSION['email']!==$email) $_SESSION=[];
            limitRequests('mail:'.$email,3);
            $code=(string)random_int(10000000,99999999);
            unset($_SESSION['challenge']);
            if (!sendMessage($email,"Código de acceso personal: $code. Vence en 10 minutos. No lo compartas. Si no lo solicitaste, ignora este mensaje.","codigo")) fail('No se pudo enviar el código.',503);
            $_SESSION['challenge']=[$email,password_hash($code,PASSWORD_DEFAULT),time()+600,0];
            respond(['sent'=>true]);
        }
        if ($action==='verificar') {
            $c=$_SESSION['challenge']??null;
            if (!$c || $c[0]!==$email || $c[2]<time() || ++$_SESSION['challenge'][3]>5 || !password_verify(field('codigo',8),$c[1]))
                fail('Código incorrecto o vencido.');
            session_regenerate_id(true);
            $_SESSION=['email'=>$email,'until'=>time()+1800];
            respond(['verified'=>true,'exists'=>(bool)queryDb('SELECT id FROM users WHERE email=?',[$email])->fetchColumn()]);
        }
        $name=field('nombre',120);
        $message=field('mensaje',2000,$action==='alta');
        if ($action==='contacto') {
            limitRequests('contact:'.$email,4);
            $topic=choice('asunto',['Consulta general','Prensa','Cooperación','Programas']);
            $id=bin2hex(random_bytes(10));
            queryDb('INSERT INTO contacts(id,email,name,topic,message,policy) VALUES(?,?,?,?,?,?)',[$id,$email,$name,$topic,$message,$version]);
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
        $optIn=field('comunicaciones',2,true);
        if (!in_array($optIn,['','si'],true)) fail('Revisa las preferencias.');
        $db->beginTransaction();
        $id=strtoupper(bin2hex(random_bytes(8)));
        if (!queryDb('INSERT INTO users(id,email,profile,policy) VALUES(?,?,?,?) ON CONFLICT(email) DO NOTHING',[$id,$email,json_encode($data),$version])->rowCount())
            fail('Ya existe una cuenta. Entra con tu correo.',409);
        queryDb('INSERT INTO decisions(subject,purpose,accepted,policy) VALUES(?,?,?,?)',[$id,'promociones',(int)($optIn==='si'),$version]);
        $db->commit();
        $sent=sendMessage('voluntarios@'.DOMAIN,"Nueva vinculación registrada: $id");
        sendMessage($email,"Tu registro se ha confirmado. Tu código de voluntariado es $id.",'alta');
        respond(['received'=>$id,'notified'=>$sent],201);
    }
    $user=queryDb('SELECT * FROM users WHERE email=?',[$owner])->fetch();
    if (!$user) fail('Completa tu registro.',403);
    require __DIR__.'/comunidad.php';
} catch (Throwable $e) {
    fail('No se pudo confirmar la operación. Consulta el estado antes de repetirla.',503);
}
