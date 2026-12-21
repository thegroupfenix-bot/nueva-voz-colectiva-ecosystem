<?php
if (!isset($user)) {http_response_code(404);exit;}
$id=$user['id'];
$profile=json_decode($user['profile'],true);
if (in_array($action,['perfil','foto','quitarFoto'],true)) require __DIR__.'/perfil.php';
$brand=choice('programa',['nvc','42']);
$member=queryDb('SELECT 1 FROM memberships WHERE user=? AND brand=?',[$id,$brand])->fetchColumn();
if ($action==='autorizar') {
    if (field('version')!==$version || field('acepto')!=='si') fail('Se requiere autorización específica.');
    queryDb('INSERT OR IGNORE INTO memberships(user,brand,policy) VALUES(?,?,?)',[$id,$brand,$version]);
    respond(['ok'=>true]);
}
if ($action==='solicitud') {
    limitRequests('request:'.$id,5);
    queryDb('INSERT INTO requests(user,kind,detail) VALUES(?,?,?)',[$id,choice('tipo',['Rectificación','Supresión','Consulta','Revocación']),field('detalle',1000)]);
    respond(['received'=>$db->lastInsertId()],201);
}
if ($action==='permisosComerciales') {
    $contacts=destinations($owner,$profile);
    $choices=commercialChoice($contacts);
    $db->beginTransaction();
    saveChoices($id,$contacts,$choices,'cuenta');
    $db->commit();
    respond(['ok'=>true,'channels'=>activeChoices($id,$contacts)]);
}
if ($action==='preferencia') {
    if (field('version')!==$version) fail('Revisa la política vigente.');
    $purpose=choice('finalidad',['promociones','encuestas']);
    $value=choice('acepto',['si','no'])==='si'?1:0;
    queryDb('INSERT INTO decisions(subject,purpose,accepted,policy) VALUES(?,?,?,?)',[$id,$purpose,$value,$version]);
    respond(['ok'=>true]);
}
if ($action==='privacidad') {
    queryDb('UPDATE users SET privacy=? WHERE id=?',[choice('visibilidad',['privado','avisos de jornadas']),$id]);
    respond(['ok'=>true]);
}
$path=[];
foreach (['pais','departamento','municipio','localidad'] as $key) {
    $value=$profile[$key];
    if ($key==='pais' && strtolower($value)==='colombia') $value='Colombia';
    $path[]=rawurlencode($value);
}
$zones=[''];
foreach (array_keys($path) as $i) $zones[]=implode('/',array_slice($path,0,$i+1));
$role=$user['role'];
$global=in_array($role,['Superadministrador','Administrador institucional'],true);
$scope=$global?'':$user['scope'];
$manage=$global || ($scope!=='' && in_array($role,['Coordinador departamental','Coordinador municipal','Coordinador comunitario','Gestor de actividades'],true));
if (in_array($action,['guardarTalentos','buscarTalentos','agregarSaber'],true)){
    if(!$member||field('version')!==$version)fail('Necesitas vinculación al programa y política vigente.',403);
    if($action==='guardarTalentos'){
        $db->beginTransaction();
        saveSkills($id,$brand,$version);
        $db->commit();
        respond(['ok'=>true]);
    }
    if(!$global)fail('Sin permiso.',403);
    if($action==='agregarSaber'){
        $kind=choice('categoria',array_keys($catalogSkills));
        $label=skillText(field('saber',90));
        if(in_array($label,skillOptions($brand)[$kind],true)||$label==='Otro')fail('Esta opción ya existe.');
        queryDb('INSERT INTO skill_options VALUES(?,?,?)',[$brand,$kind,$label]);
        respond(['ok'=>true]);
    }
    $city=field('ciudad',80,true);
    $skill=field('competencia',90,true);
    $dep=field('departamento',30,true);
    $rows=queryDb("SELECT u.id,json_extract(u.profile,'$.municipio') city,t.skills,t.experience FROM talents t JOIN users u ON u.id=t.user JOIN memberships m ON m.user=u.id AND m.brand=t.brand WHERE t.brand=? AND t.shared=1 AND t.policy=? AND u.policy=? AND (?='' OR json_extract(u.profile,'$.departamento')=?) AND (?='' OR json_extract(u.profile,'$.municipio')=?) AND (?='' OR EXISTS(SELECT 1 FROM json_each(t.skills) s WHERE instr(lower(json_extract(s.value,'$.label')),lower(?))>0)) ORDER BY u.id LIMIT 50",[$brand,$version,$version,$dep,$dep,$city,$city,$skill,$skill])->fetchAll();
    queryDb('INSERT INTO audit(actor,action,target) VALUES(?,?,?)',[$id,'consulta-talentos',$brand]);
    respond(['results'=>$rows]);
}
$allowed=fn($zone)=>$global || ($manage && str_starts_with($zone.'/',$scope.'/'));
$db->exec("CREATE TABLE IF NOT EXISTS schedules(activity INTEGER PRIMARY KEY REFERENCES activities ON DELETE CASCADE,starts TEXT,lead TEXT,release TEXT)");
if ($member) {
    if ($brand==='42' && str_starts_with($action,'conecta')) require __DIR__.'/conecta.php';
    if ($action==='direccion') require __DIR__.'/direccion.php';
    if (str_starts_with($action,'cms')) require __DIR__.'/centro.php';
    if (str_starts_with($action,'red')) require __DIR__.'/red.php';
    if (str_starts_with($action,'concurso')) require __DIR__.'/concursos.php';
}
$goals=require __DIR__.'/metas.php';
if ($member && $action==='mapa') require __DIR__.'/mapa.php';
if ($member && in_array($action,['panel','renovar'],true)) require __DIR__.'/credenciales.php';
if ($action==='panel') {
    $events=[];$awards=[];$progress=[];
    if ($member) {
        $events=queryDb('SELECT a.*,s.starts,s.lead,t.user IS NOT NULL AS joined,t.hours,t.certificate FROM activities a LEFT JOIN schedules s ON a.id=s.activity LEFT JOIN attendance t ON a.id=t.activity AND t.user=? WHERE brand=? AND scope IN (?,?,?,?,?) AND (s.release IS NULL OR s.release<=?) ORDER BY day,starts',[$id,$brand,...$zones,gmdate('Y-m-d',time()-18000)])->fetchAll();
        $metrics=array_fill_keys(['Horas','Jornadas','Formación','Aporte','Coordinación'],0);
        foreach ($events as $event) if ($event['hours']!==null) {
            $metrics['Horas']+=$event['hours'];
            $metrics['Jornadas']++;
            if (isset($metrics[$event['kind']])) $metrics[$event['kind']]++;
        }
        foreach (queryDb('SELECT * FROM rules WHERE brand=?',[$brand]) as $rule)
            if ($metrics[$rule['metric']]>=$rule['minimum']) $awards[]=$rule;
            else $progress[]=$rule+['current'=>$metrics[$rule['metric']]];
    }
    $notifications=[];
    if ($member) require __DIR__.'/agenda-privada.php';
    $admin=[];
    if ($manage && $member) {
        foreach (queryDb('SELECT id,title,scope FROM activities WHERE brand=?',[$brand]) as $a) if ($allowed($a['scope'])) {
            $a['participants']=queryDb('SELECT user,hours,certificate FROM attendance WHERE activity=?',[$a['id']])->fetchAll();
            $admin[]=$a;
        }
    }
    $prefs=queryDb("SELECT purpose,accepted FROM decisions WHERE subject=? AND purpose NOT LIKE 'beneficios:%' ORDER BY id",[$id])->fetchAll(PDO::FETCH_KEY_PAIR);
    $photo=null;
    if ($db->query("SELECT 1 FROM sqlite_master WHERE type='table' AND name='portraits'")->fetchColumn())
        $photo=queryDb('SELECT jpeg FROM portraits WHERE user=?',[$id])->fetchColumn() ?: null;
    $talent=queryDb('SELECT skills,experience,shared,policy FROM talents WHERE user=? AND brand=?',[$id,$brand])->fetch();
    if($talent && $talent['policy']!==$version)$talent['shared']=0;
    respond(['skillOptions'=>skillOptions($brand),'talent'=>$talent,'channels'=>activeChoices($id,destinations($owner,$profile)),'goals'=>$goals,'email'=>$owner,'photo'=>$photo,'issued'=>$issued??null,'notifications'=>$notifications,'pass'=>$pass??null,'progress'=>$progress,'preferences'=>$prefs,'id'=>$id,'profile'=>$profile,'role'=>$role,'privacy'=>$user['privacy'],'member'=>(bool)$member,
        'events'=>$events,'awards'=>$awards,'admin'=>$admin,'manage'=>$manage,'global'=>$global,'scope'=>$scope,
        'requests'=>queryDb('SELECT id,kind,status FROM requests WHERE user=?',[$id])->fetchAll()]);
}
if (!$member) fail('Autoriza este programa.',403);
if (in_array($action,['automatizar','gestion','asignar','tramitar','rebote'],true)) {
    if ($role!=='Superadministrador') fail('Sin permiso.',403);
    require __DIR__.'/gestion.php';
}
if (in_array($action,['comunidad','proponer','moderar','responder'],true)) require __DIR__.'/participacion.php';
if (in_array($action,['estudiar','leido','cancelar','evaluar'],true)) require __DIR__.'/agenda-privada.php';
$db->beginTransaction();
if ($action==='inscribir') {
    $target=field('actividad');
    $event=queryDb('SELECT * FROM activities WHERE id=? AND brand=? AND NOT EXISTS(SELECT 1 FROM schedules WHERE activity=activities.id AND release>?)',[$target,$brand,gmdate('Y-m-d',time()-18000)])->fetch();
    if (!$event || $event['day']<gmdate('Y-m-d',time()-18000) || !in_array($event['scope'],$zones,true)) fail('Jornada no disponible.',403);
    require __DIR__.'/agenda-privada.php';
    if (!queryDb('INSERT OR IGNORE INTO attendance(activity,user) VALUES(?,?)',[$event['id'],$id])->rowCount()) fail('Ya estás inscrito.',409);
} else {
    if (!$manage) fail('Sin permiso.',403);
    if ($action==='crear') {
        $zone=field('zona',500,true);
        $day=field('fecha');
        if (!$allowed($zone) || !preg_match('/^\d{4}-\d{2}-\d{2}$/D',$day) || date('Y-m-d',strtotime($day)?:0)!==$day) fail('Revisa zona y fecha.');
        $weekly=field('semanas',2,true) ?: '1';
        $time=field('hora',5,true);
        $lead=field('responsable',100,true);
        $release=field('publicacion',10,true);
        if (!ctype_digit($weekly) || $weekly<1 || $weekly>52 || ($time && !preg_match('/^([01]\d|2[0-3]):[0-5]\d$/D',$time))) fail('Revisa la hora y la frecuencia.');
        if ($release && ($release>$day || date('Y-m-d',strtotime($release)?:0)!==$release)) fail('Revisa la fecha de publicación.');
        $initial=$day;
        for ($week=0;$week<(int)$weekly;$week++){
        $day=gmdate('Y-m-d',strtotime($initial.' UTC +'.$week.' weeks'));
        queryDb('INSERT INTO activities(brand,title,day,scope,kind) VALUES(?,?,?,?,?)',[$brand,field('titulo'),$day,$zone,choice('categoria',['Actividad','Formación','Aporte','Coordinación'])]);
        $target=$db->lastInsertId();
        queryDb('INSERT INTO schedules VALUES(?,?,?,?)',[$target,$time,$lead,$release]);
        if ($brand==='42' && field('mapa',2,true)==='si') {
            $coords=json_decode(file_get_contents(__DIR__.'/valle.json'),true);
            if (!preg_match('~^Colombia/76/(76[0-9]{3})$~D',$zone,$parts) || !isset($coords[$parts[1]])) fail('Selecciona un municipio del Valle.');
            $db->exec('CREATE TABLE IF NOT EXISTS municipal_public(activity INTEGER PRIMARY KEY REFERENCES activities(id) ON DELETE CASCADE)');
            queryDb('INSERT INTO municipal_public VALUES(?)',[$target]);
        }
        require __DIR__.'/agenda-privada.php';
        if($week+1<(int)$weekly)queryDb('INSERT INTO audit(actor,action,target) VALUES(?,?,?)',[$id,$action,$brand.'/'.$target]);
        }
    } elseif ($action==='regla' && $global) {
        $min=field('minimo',6);
        if (!ctype_digit($min) || (int)$min<1) fail('Umbral inválido.');
        queryDb('INSERT INTO rules(brand,title,metric,minimum,kind) VALUES(?,?,?,?,?)',[$brand,field('titulo'),choice('metrica',['Horas','Jornadas','Formación','Aporte','Coordinación']),$min,choice('clase',['Medalla','Nivel','Reconocimiento'])]);
        $target=$db->lastInsertId();
    } elseif (in_array($action,['validar','certificar'],true)) {
        if ($role==='Gestor de actividades' && $action==='certificar') fail('Sin permiso.',403);
        $aid=field('actividad');
        $uid=field('voluntario');
        $a=queryDb('SELECT * FROM activities WHERE id=? AND brand=?',[$aid,$brand])->fetch();
        if (!$a || !$allowed($a['scope']) || $uid===$id || $a['day']>gmdate('Y-m-d',time()-18000)) fail('Acción no autorizada.',403);
        $target=$aid.'/'.$uid;
        if ($a['kind']==='Formación') require __DIR__.'/agenda-privada.php';
        if ($action==='validar') {
            $hours=field('horas',2);
            if (!ctype_digit($hours) || $hours<1 || $hours>24) fail('Horas inválidas.');
            $st=queryDb('UPDATE attendance SET hours=? WHERE activity=? AND user=? AND hours IS NULL',[$hours,$aid,$uid]);
        } else $st=queryDb('UPDATE attendance SET certificate=? WHERE activity=? AND user=? AND hours IS NOT NULL AND certificate IS NULL',[bin2hex(random_bytes(12)),$aid,$uid]);
        if (!$st->rowCount()) fail('Inscripción o estado inválido.');
    } else fail('Acción no permitida.',403);
    queryDb('INSERT INTO audit(actor,action,target) VALUES(?,?,?)',[$id,$action,$brand.'/'.$target]);
}
$db->commit();
if ($action==='inscribir') sendMessage($owner,"Inscripción confirmada: ".$event['title']." · ".$event['day'],'inscribir',$brand);
if ($action==='certificar') sendMessage(queryDb('SELECT email FROM users WHERE id=?',[$uid])->fetchColumn(),'Consulta tu certificado en el panel.','certificar',$brand);
respond(['ok'=>true]);
