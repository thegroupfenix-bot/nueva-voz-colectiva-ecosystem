<?php
if (!isset($member,$db,$id,$brand,$action)||!$member||!str_starts_with($action,'concurso')){http_response_code(404);exit;}
$db->exec(<<<'SQL'
CREATE TABLE IF NOT EXISTS contests(id INTEGER PRIMARY KEY, brand TEXT, title TEXT, start TEXT, end TEXT, status TEXT, config TEXT);
CREATE TABLE IF NOT EXISTS prizes(id INTEGER PRIMARY KEY, brand TEXT, title TEXT, stock INTEGER CHECK(stock>=0), start TEXT, config TEXT);
CREATE TABLE IF NOT EXISTS candidates(id INTEGER PRIMARY KEY,contest INTEGER REFERENCES contests,user TEXT REFERENCES users, city TEXT, data TEXT, status TEXT DEFAULT 'Pendiente', UNIQUE(contest,user));
CREATE TABLE IF NOT EXISTS grading(entry INTEGER REFERENCES candidates,judge TEXT,score INTEGER, PRIMARY KEY(entry,judge));
CREATE TABLE IF NOT EXISTS winners(entry INTEGER PRIMARY KEY REFERENCES candidates,prize INTEGER REFERENCES prizes,delivered TEXT);
CREATE TABLE IF NOT EXISTS contest_media(id INTEGER PRIMARY KEY,kind TEXT,content BLOB);
SQL);
if(!function_exists('contestUpload')){
function contestUpload(bool $photo=false): ?int{
    $f=$_FILES['archivo']??null;
    if(!$f||$f['error']===UPLOAD_ERR_NO_FILE)return null;
    if($f['error']!==UPLOAD_ERR_OK||!is_uploaded_file($f['tmp_name'])||$f['size']>8000000)fail('Revisa el archivo (máximo 8 MB).');
    $raw=file_get_contents($f['tmp_name']);
    $size=@getimagesizefromstring($raw);
    if($size&&in_array($size[2],[IMAGETYPE_JPEG,IMAGETYPE_PNG],true)&&$size[0]*$size[1]<=8000000&&function_exists('imagecreatefromstring')){
        $im=@imagecreatefromstring($raw);
        if(!$im)fail('Fotografía inválida.');
        ob_start();$ok=imagejpeg($im,null,85);$raw=ob_get_clean();
        if(!$ok||!$raw)fail('No se pudo preparar la imagen.');
        $type='jpeg';
    }elseif(!$photo&&preg_match('//u',$raw)&&!preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F]/',$raw)&&strlen($raw)<100000)$type='txt';
    elseif(!$photo&&substr($raw,4,4)==='ftyp'&&in_array(substr($raw,8,4),['isom','mp42','mp41','iso2'],true)&&str_contains($raw,'moov')&&str_contains($raw,'mdat')&&class_exists('finfo')&&(new finfo(FILEINFO_MIME_TYPE))->buffer($raw)==='video/mp4')$type='mp4';
    else fail('Usa JPEG o PNG de hasta 8 megapíxeles'.($photo?'':', MP4 o texto UTF-8 de hasta 99 KB').'.');
    global $db;
    queryDb('INSERT INTO contest_media VALUES(NULL,?,?)',[$type,$raw]);
    return (int)$db->lastInsertId();
}
function contestDate($key){
    $value=field($key,10);
    if(!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$value)||gmdate('Y-m-d',strtotime($value.' UTC')?:0)!==$value)fail('Fecha inválida.');
    return $value;
}
function contestList($key,$max=20,$optional=false){
    $values=array_values(array_unique(array_filter(array_map('trim',explode('|',field($key,2000,$optional))),'strlen')));
    if(count($values)>$max||(!$optional&&!$values))fail('Revisa '.$key);
    return $values;
}
}
$today=gmdate('Y-m-d',time()-18000);
$policyReady=hash_equals($version,trim(@file_get_contents($dir.'/concursos.sha256')?:''));
$cityCode=$profile['municipio'];
$eligible=function($config)use($profile,$cityCode){
    return strtolower($profile['pais'])==='colombia'&&(!$config['zonas']||in_array($cityCode,$config['zonas'],true)||in_array(substr($cityCode,0,2),$config['zonas'],true));
};
$phase=fn($row)=>$row['status']!=='Publicado'?$row['status']:($today<$row['start']?'Programado':($today>$row['end']?'Evaluación':'Abierto'));
if($action==='concursoLista'||$action==='concursoArchivo'){
    $list=[];$assets=[];$inventory=[];
    $asset=function($ref)use(&$assets){if($ref)$assets[]=(int)$ref;};
    foreach(queryDb('SELECT * FROM prizes WHERE brand=?',[$brand]) as $pr){
        $pr['config']=json_decode($pr['config'],true);
        if($global){$inventory[]=$pr;$asset($pr['config']['archivo']);}
        $byPrize[$pr['id']]=$pr;
    }
    foreach(queryDb('SELECT * FROM contests WHERE brand=? ORDER BY id DESC',[$brand]) as $row){
        $cfg=json_decode($row['config'],true);
        $judge=in_array($id,$cfg['jurados'],true);
        $inside=$eligible($cfg);
        if(!$global&&(!$inside&&!$judge||in_array($row['status'],['Borrador','Archivado'],true)))continue;
        $row['phase']=$phase($row);
        $row['judge']=$judge;
        $row['prize']=$byPrize[$cfg['premio']]??null;
        $asset($row['prize']['config']['archivo']??null);
        $asset($cfg['archivo']);
        if(!$global)unset($cfg['jurados']);
        $row['config']=$cfg;
        $row['entries']=[];
        foreach(queryDb('SELECT c.*,w.prize,w.delivered,(SELECT avg(score) FROM grading WHERE entry=c.id) average,(SELECT score FROM grading WHERE entry=c.id AND judge=?) mine FROM candidates c LEFT JOIN winners w ON c.id=w.entry WHERE c.contest=?',[$id,$row['id']]) as $e){
            $own=$id===$e['user'];$e['own']=$own;
            $info=json_decode($e['data'],true);
            $review=$global||$own||($judge&&$e['status']==='Aprobado');
            if(!$review&&($e['status']!=='Aprobado'||!$info['galeria']&&!$e['prize']))continue;
            if(!$global)unset($e['user'],$e['city']);
            if(!$global&&$row['status']!=='Finalizado')unset($e['average'],$e['prize']);
            if(!$global&&!$own)unset($e['delivered']);
            elseif(!$global)$e['delivered']=(bool)$e['delivered'];
            if($global)$asset($e['delivered']);
            if(!$review)unset($info['respuestas']);
            if(!$review&&(!$info['galeria']||queryDb('SELECT kind FROM contest_media WHERE id=?',[$info['archivo']])->fetchColumn()!=='jpeg'))$info['archivo']=null;
            $asset($info['archivo']);
            $e['data']=$info;$row['entries'][]=$e;
        }
        $list[]=$row;
    }
    if($action==='concursoArchivo'){
        $key=(int)field('archivo');
        if(!in_array($key,$assets,true))fail('Sin acceso.',403);
        $file=queryDb('SELECT * FROM contest_media WHERE id=?',[$key])->fetch();
        if(!$file)fail('No disponible.',404);
        header('Content-Security-Policy: sandbox');header('X-Content-Type-Options: nosniff');
        header('Content-Type: '.($file['kind']==='jpeg'?'image/jpeg':'application/octet-stream'));
        header('Content-Disposition: attachment; filename="aporte.'.$file['kind'].'"');
        echo $file['content'];exit;
    }
    $history=$global?queryDb("SELECT action,target,created FROM audit WHERE action LIKE 'concurso%' AND target LIKE ? ORDER BY rowid DESC LIMIT 100",[$brand.'/%'])->fetchAll():[];
    respond(compact('list','inventory','history','policyReady','version'));
}
$db->beginTransaction();
$ref='';
if(in_array($action,['concursoCrear','concursoPremio'],true)){
    if(!$global)fail('Sin permiso.',403);
    $catalog=json_decode(file_get_contents(__DIR__.'/divipola.json'),true);
    $zonesInput=contestList('zonas',300,true);
    if($brand==='42'&&!$zonesInput)$zonesInput=['76'];
    foreach($zonesInput as $z)if(($brand==='42'&&substr($z,0,2)!=='76')||(!isset($catalog[$z])&&!isset($catalog[substr($z,0,2)]['municipios'][$z])))fail('Territorio no permitido.');
    $cfg=['categoria'=>field('categoria'),'descripcion'=>field('detalle',1600),'condiciones'=>field('mensaje',3000),'zonas'=>$zonesInput,'archivo'=>contestUpload(true)];
    $start=contestDate('inicio');$title=field('titulo');
    if($action==='concursoCrear'){
        $end=contestDate('fin');
        if($end<$start||$end<$today)fail('Revisa el periodo.');
        $cfg+=['jurados'=>contestList('jurados'),'criterios'=>contestList('criterios'),'categorias'=>contestList('categorias'),'preguntas'=>contestList('preguntas',12,true),'requisitos'=>field('requisitos',500),'premio'=>field('premio')];
        foreach($cfg['jurados'] as $j)if(!queryDb('SELECT 1 FROM memberships WHERE brand=? AND user=?',[$brand,$j])->fetchColumn())fail('Jurado sin vinculación.');
        $prize=queryDb('SELECT * FROM prizes WHERE brand=? AND id=? AND stock>0 AND start<=?',[$brand,$cfg['premio'],$end])->fetch();
        if(!$prize)fail('Premio no disponible.');
        $pz=json_decode($prize['config'],true)['zonas'];
        if($pz&&!$zonesInput)fail('El premio tiene restricciones territoriales.');
        foreach($zonesInput as $z)if($pz&&!in_array($z,$pz,true)&&!in_array(substr($z,0,2),$pz,true))fail('El premio no cubre este territorio.');
        queryDb("INSERT INTO contests VALUES(NULL,?,?,?,?,'Borrador',?)",[$brand,$title,$start,$end,json_encode($cfg)]);
    }else{
        $cfg+=['tipo'=>choice('tipo',['Físico','Digital']),'patrocinador'=>field('patrocinador',100,true)];
        $count=field('cantidad',5);
        if(!ctype_digit($count)||$count<1)fail('Cantidad incorrecta.');
        queryDb('INSERT INTO prizes VALUES(NULL,?,?,?,?,?)',[$brand,$title,$count,$start,json_encode($cfg)]);
    }
    $ref=$db->lastInsertId();
}else{
    $cid=field('concurso');
    $row=queryDb('SELECT * FROM contests WHERE id=? AND brand=?',[$cid,$brand])->fetch();
    if(!$row)fail('Concurso no disponible.',404);
    $cfg=json_decode($row['config'],true);
    $state=$phase($row);
    $ref=$cid;
    if($action==='concursoInscribir'){
        if(!$policyReady||field('version')!==$version||field('acepto')!=='si')fail('Revisa las autorizaciones.');
        if($state!=='Abierto'||!$eligible($cfg)||in_array($id,$cfg['jurados'],true)||$global)fail('No disponible para tu cuenta.',403);
        $info=['categoria'=>choice('categoria',$cfg['categorias']),'galeria'=>field('galeria',2,true)==='si','respuestas'=>[],'archivo'=>contestUpload(),'policy'=>$version];
        foreach($cfg['preguntas'] as $k=>$question)$info['respuestas'][]=field('r'.$k,400);
        if(!queryDb('INSERT OR IGNORE INTO candidates(contest,user,city,data) VALUES(?,?,?,?)',[$cid,$id,$cityCode,json_encode($info)])->rowCount())fail('Ya existe tu inscripción.',409);
    }elseif($action==='concursoEstado'&&$global){
        $next=choice('estado',['Publicado','Finalizado','Archivado']);
        if(!in_array($next,['Borrador'=>['Publicado','Archivado'],'Evaluación'=>['Finalizado'],'Finalizado'=>['Archivado']][$state]??[],true))fail('Transición incorrecta.');
        if($next==='Publicado'){
            if($row['end']<$today)fail('La convocatoria ya venció.');
            if(!$policyReady)fail('Política de concursos pendiente.');
            if(!queryDb('UPDATE prizes SET stock=stock-1 WHERE id=? AND brand=? AND stock>0',[$cfg['premio'],$brand])->rowCount())fail('Premio agotado.');
        }
        if($next==='Finalizado'&&!queryDb('SELECT 1 FROM winners JOIN candidates ON entry=candidates.id WHERE contest=?',[$cid])->fetchColumn()){
            if(queryDb("SELECT 1 FROM candidates WHERE contest=? AND status!='Rechazado'",[$cid])->fetchColumn())fail('Revisa las candidaturas y adjudica el premio.');
            queryDb('UPDATE prizes SET stock=stock+1 WHERE id=?',[$cfg['premio']]);
        }
        if($next==='Archivado'&&queryDb('SELECT 1 FROM winners JOIN candidates ON entry=candidates.id WHERE contest=? AND delivered IS NULL',[$cid])->fetchColumn())fail('Confirma primero la entrega.');
        queryDb('UPDATE contests SET status=? WHERE id=?',[$next,$cid]);$ref.='/'.$next;
    }else{
        $eid=field('entrada');
        $e=queryDb('SELECT * FROM candidates WHERE contest=? AND id=?',[$cid,$eid])->fetch();
        if(!$e)fail('Inscripción no encontrada.');
        $ref.='/'.$eid;
        if($action==='concursoModerar'&&$global&&in_array($state,['Abierto','Evaluación'],true)&&$e['status']==='Pendiente'){
            $decision=choice('estado',['Aprobado','Rechazado']);
            queryDb('UPDATE candidates SET status=? WHERE id=?',[$decision,$eid]);$ref.='/'.$decision;
        }elseif($action==='concursoPuntuar'&&$state==='Evaluación'&&$e['status']==='Aprobado'&&in_array($id,$cfg['jurados'],true)&&$id!==$e['user']){
            $scores=[];
            foreach($cfg['criterios'] as $k=>$label){
                $s=field('nota'.$k,3);if(!ctype_digit($s)||$s>100)fail('Califica entre 0 y 100.');
                $scores[]=(int)$s;
            }
            if(!queryDb('INSERT OR IGNORE INTO grading VALUES(?,?,?)',[$eid,$id,array_sum($scores)/count($scores)])->rowCount())fail('Voto ya registrado.');
        }elseif($action==='concursoAdjudicar'&&$global&&$state==='Evaluación'){
            $rank=queryDb("SELECT c.id,count(g.judge) votes,avg(g.score) score FROM candidates c LEFT JOIN grading g ON c.id=g.entry WHERE c.contest=? AND c.status='Aprobado' GROUP BY c.id ORDER BY score DESC,c.id",[$cid])->fetchAll();
            foreach($rank as $r)if($r['votes']!==count($cfg['jurados']))fail('Faltan calificaciones.');
            if(!$rank||(int)$eid!==$rank[0]['id']||queryDb("SELECT 1 FROM candidates WHERE contest=? AND status='Pendiente'",[$cid])->fetchColumn())fail('Revisa moderación y clasificación.');
            if(!queryDb('INSERT OR IGNORE INTO winners(entry,prize) VALUES(?,?)',[$eid,$cfg['premio']])->rowCount())fail('Premio ya asignado.',409);
        }elseif($action==='concursoEntregar'&&$global&&$state==='Finalizado'){
            $proof=contestUpload(true);
            if(!$proof||!queryDb('UPDATE winners SET delivered=? WHERE entry=? AND delivered IS NULL AND prize IN (SELECT id FROM prizes WHERE start<=?)',[$proof,$eid,$today])->rowCount())fail('Revisa evidencia y disponibilidad.');
        }else fail('Operación no autorizada.',403);
    }
}
queryDb('INSERT INTO audit(actor,action,target) VALUES(?,?,?)',[$id,$action,$brand.'/'.$ref]);
$db->commit();
respond(['ok'=>true]);
