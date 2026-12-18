<?php
if (!isset($user,$member) || !$member) {http_response_code(403);exit;}
$db->exec(<<<'SQL'
CREATE TABLE IF NOT EXISTS initiatives(
 id INTEGER PRIMARY KEY,brand TEXT,scope TEXT,kind TEXT,title TEXT,details TEXT,
 start TEXT,end TEXT,author TEXT,state TEXT,settings TEXT,parent INTEGER);
CREATE TABLE IF NOT EXISTS wall_media(initiative INTEGER PRIMARY KEY,jpeg TEXT);
CREATE TABLE IF NOT EXISTS wall_flags(initiative INTEGER,user TEXT,reason TEXT,PRIMARY KEY(initiative,user));
CREATE TABLE IF NOT EXISTS wall_likes(initiative INTEGER,user TEXT,PRIMARY KEY(initiative,user));
CREATE TABLE IF NOT EXISTS participation(
 initiative INTEGER,user TEXT,PRIMARY KEY(initiative,user));
CREATE TABLE IF NOT EXISTS totals(
 initiative INTEGER,question INTEGER,option INTEGER,n INTEGER,
 PRIMARY KEY(initiative,question,option));
SQL);
$today=gmdate('Y-m-d',time()-18000);
$networks=['municipio'=>$zones[3],'localidad'=>$zones[4]];
foreach (['barrio','corregimiento','vereda'] as $k) if (!empty($profile[$k]))
    $networks[$k]=$zones[3].'/'.$k.'/'.rawurlencode(strtolower(trim($profile[$k])));
$visible=fn($row)=>in_array($row['scope'],array_merge($zones,$networks),true);
if ($action==='comunidad') {
    $rows=[];
    foreach (queryDb('SELECT * FROM initiatives WHERE brand=? ORDER BY id DESC',[$brand]) as $row) {
        $mod=$allowed($row['scope']);
        if (!$mod && (!$visible($row) || $row['state']!=='visible' || $row['start']>$today)) continue;
        $key=$row['id'];
        if (!$mod && $row['parent'] && !queryDb("SELECT 1 FROM initiatives WHERE id=? AND brand=? AND state='visible'",[$row['parent'],$brand])->fetchColumn()) continue;
        $row['moderate']=$mod && $row['author']!==$id;
        $row['mine']=$row['author']===$id;
        $row['media']=(bool)queryDb('SELECT 1 FROM wall_media WHERE initiative=?',[$key])->fetchColumn();
        $row['liked']=(bool)queryDb('SELECT 1 FROM wall_likes WHERE initiative=? AND user=?',[$key,$id])->fetchColumn();
        $row['likes']=queryDb('SELECT count(*) FROM wall_likes WHERE initiative=?',[$key])->fetchColumn();
        $row['flagged']=(bool)queryDb('SELECT 1 FROM wall_flags WHERE initiative=? AND user=?',[$key,$id])->fetchColumn();
        if ($row['moderate']) $row['flags']=queryDb('SELECT DISTINCT reason FROM wall_flags WHERE initiative=?',[$key])->fetchAll(PDO::FETCH_COLUMN);
        $row['active']=$visible($row) && $row['state']==='visible' && $row['start']<=$today && $row['end']>=$today;
        $row['joined']=(bool)queryDb('SELECT 1 FROM participation WHERE initiative=? AND user=?',[$key,$id])->fetchColumn();
        $row['settings']=json_decode($row['settings'],true);
        $count=queryDb('SELECT count(*) FROM participation WHERE initiative=?',[$key])->fetchColumn();
        $row['count']=$count>=5?$count:null;
        if ($row['kind']==='Encuesta' && $count>=5 && $today>$row['end'] && $mod)
            $row['results']=queryDb('SELECT question,option,n FROM totals WHERE initiative=?',[$key])->fetchAll();
        if ($row['kind']==='Reto') {
            $a=$row['settings']['actividad'];
            $hours=queryDb('SELECT count(*) AS people,sum(hours) AS total FROM attendance WHERE activity=? AND hours IS NOT NULL',[$a])->fetch();
            $row['hours']=$hours['people']>=5?$hours['total']:null;
        }
        $row['network']=array_search($row['scope'],$networks,true) ?: null;
        unset($row['author'],$row['scope']);
        $rows[]=$row;
    }
    $pending=queryDb("SELECT id,title,state FROM initiatives WHERE brand=? AND author=? AND state!='visible' ORDER BY id DESC",[$brand,$id])->fetchAll();
    respond(['pending'=>$pending,'items'=>$rows,'networks'=>array_keys($networks)]);
}
$db->beginTransaction();
if ($action==='proponer') {
    limitRequests('post:'.$id,10);
    $kind=choice('tipo',['Propuesta','Comentario','Equipo','Publicación','Encuesta','Reto']);
    $official=in_array($kind,['Encuesta','Reto'],true);
    $level=field('red',20,true) ?: 'localidad';
    if (!$official && !isset($networks[$level])) fail('Red no disponible.');
    $scopeInput=$official?field('zona',500,true):$networks[$level];
    $start=$today;
    $end='9999-12-31';
    $settings=[];
    $parent=null;
    if ($official) {
        if (!$allowed($scopeInput)) fail('Sin permiso territorial.',403);
        $start=field('inicio');$end=field('fin');
        foreach ([$start,$end] as $date) if (!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$date) || gmdate('Y-m-d',strtotime($date.' UTC')?:0)!==$date) fail('Fecha incorrecta.');
        if ($start>$end || $end<$today) fail('Revisa el intervalo.');
        if ($kind==='Encuesta') {
            foreach (explode("\n",field('preguntas',1800)) as $line) {
                $parts=array_map('trim',explode('|',$line));
                if (count($parts)<3 || count($parts)>9 || in_array('',$parts,true) || count(array_unique($parts))!==count($parts)) fail('Indica pregunta y al menos dos opciones diferentes.');
                $settings['questions'][]=$parts;
            }
        } else {
            $a=queryDb('SELECT * FROM activities WHERE id=? AND brand=? AND scope=?',[field('actividad'),$brand,$scopeInput])->fetch();
            $goal=field('meta',6);
            if (!$a || $a['day']<$start || $a['day']>$end || !ctype_digit($goal) || (int)$goal<1) fail('Revisa jornada, fecha y meta.');
            $settings=['actividad'=>$a['id'],'meta'=>(int)$goal,'categoria'=>choice('categoria',['Departamental','Municipal','Barrial','Rural','Temático','Individual','Colectivo'])];
        }
    } elseif ($kind==='Comentario') {
        $parent=field('padre');
        if (!queryDb("SELECT id FROM initiatives WHERE id=? AND brand=? AND scope=? AND state='visible' AND kind IN ('Publicación','Propuesta','Equipo')",[$parent,$brand,$scopeInput])->fetchColumn()) fail('Publicación no disponible.');
    }
    queryDb('INSERT INTO initiatives(brand,scope,kind,title,details,start,end,author,state,settings,parent) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
        [$brand,$scopeInput,$kind,field('titulo'),field('detalle',1000),$start,$end,$id,$official?'visible':'pendiente',json_encode($settings),$parent]);
    $key=$db->lastInsertId();
    if (isset($_POST['imagen'])) {
        if ($official || $parent || field('acepto')!=='si' || field('version')!==$version) fail('Confirma los permisos de publicación.');
        if (!function_exists('imagecreatefromstring') || !function_exists('imagejpeg')) fail('Las fotografías requieren GD.',503);
        $raw=$_POST['imagen'];
        if (!is_string($raw) || strlen($raw)>340000) fail('Foto demasiado grande.');
        $bytes=base64_decode($raw,true);
        $size=$bytes ? @getimagesizefromstring($bytes) : false;
        if (!$size || $size[2]!==IMAGETYPE_JPEG || max($size[0],$size[1])>1280) fail('Foto no válida.');
        $img=@imagecreatefromstring($bytes);
        if (!$img) fail('Foto dañada.');
        ob_start();
        $ok=imagejpeg($img,null,82);
        $clean=ob_get_clean();
        if (!$ok || !$clean || strlen($clean)>300000) fail('Reduce el tamaño de la foto.');
        queryDb('INSERT INTO wall_media VALUES(?,?)',[$key,base64_encode($clean)]);
        queryDb('INSERT INTO decisions(subject,purpose,accepted,policy) VALUES(?,?,1,?)',[$id,'muro/'.$key,$version]);
    }
} else {
    $key=field('id');
    $item=queryDb('SELECT * FROM initiatives WHERE id=? AND brand=?',[$key,$brand])->fetch();
    if (!$item) fail('Elemento no disponible.',404);
    if ($action==='moderar') {
        if (!$allowed($item['scope']) || $item['author']===$id) fail('Se requiere otro moderador autorizado.',403);
        queryDb('DELETE FROM wall_flags WHERE initiative=?',[$key]);
        queryDb('UPDATE initiatives SET state=? WHERE id=?',[choice('estado',['visible','retirado']),$key]);
    } elseif ($action==='responder' && isset($_POST['muro'])) {
        $op=choice('muro',['foto','reaccion','reporte']);
        $live=$visible($item) && $item['state']==='visible' && $item['start']<=$today;
        if ($item['parent'] && !queryDb("SELECT 1 FROM initiatives WHERE id=? AND brand=? AND state='visible'",[$item['parent'],$brand])->fetchColumn()) $live=false;
        if ($op==='foto') {
            if (!$live && !$allowed($item['scope'])) fail('Foto no disponible.',403);
            $image=queryDb('SELECT jpeg FROM wall_media WHERE initiative=?',[$key])->fetchColumn();
            if (!$image) fail('Foto no disponible.',404);
            $db->commit();
            respond(['jpeg'=>$image]);
        }
        if (!$live || in_array($item['kind'],['Encuesta','Reto'],true)) fail('Publicación no disponible.',403);
        if ($item['parent'] && !queryDb("SELECT 1 FROM initiatives WHERE id=? AND brand=? AND state='visible'",[$item['parent'],$brand])->fetchColumn()) fail('Publicación no disponible.',403);
        if ($op==='reaccion') {
            if (choice('valor',['si','no'])==='si') queryDb('INSERT OR IGNORE INTO wall_likes VALUES(?,?)',[$key,$id]);
            else queryDb('DELETE FROM wall_likes WHERE initiative=? AND user=?',[$key,$id]);
        } else {
            limitRequests('report:'.$id,10);
            queryDb('INSERT OR IGNORE INTO wall_flags VALUES(?,?,?)',[$key,$id,choice('motivo',['Privacidad','Abuso','Spam','Otro'])]);
        }
    } elseif ($action==='responder') {
        if (!$visible($item) || $item['state']!=='visible' || $today<$item['start'] || $item['end']<$today || !in_array($item['kind'],['Equipo','Encuesta'],true)) fail('Fuera de convocatoria.',403);
        if (!queryDb('INSERT OR IGNORE INTO participation VALUES(?,?)',[$item['id'],$id])->rowCount()) fail('Ya participaste.',409);
        if ($item['kind']==='Encuesta') {
            if (field('acepto')!=='si' || field('version')!==$version) fail('Revisa la autorización.');
            queryDb('INSERT INTO decisions(subject,purpose,accepted,policy) VALUES(?,?,1,?)',[$id,'encuesta/'.$item['id'],$version]);
            foreach (json_decode($item['settings'],true)['questions'] as $q=>$parts) {
                $option=field('q'.$q,1);
                if (!ctype_digit($option) || $option==='0' || !isset($parts[$option])) fail('Responde todas las preguntas.');
                queryDb('INSERT INTO totals VALUES(?,?,?,1) ON CONFLICT(initiative,question,option) DO UPDATE SET n=n+1',[$item['id'],$q,(int)$option]);
            }
        }
    } else fail('Acción desconocida.',400);
}
if ($action!=='responder') queryDb('INSERT INTO audit(actor,action,target) VALUES(?,?,?)',[$id,$action,$brand.'/comunidad/'.$key]);
$db->commit();
respond(['ok'=>true]);
