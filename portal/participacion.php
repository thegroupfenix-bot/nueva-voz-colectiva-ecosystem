<?php
if (!isset($user,$member) || !$member) {http_response_code(403);exit;}
$db->exec(<<<'SQL'
CREATE TABLE IF NOT EXISTS initiatives(
 id INTEGER PRIMARY KEY,brand TEXT,scope TEXT,kind TEXT,title TEXT,details TEXT,
 start TEXT,end TEXT,author TEXT,state TEXT,settings TEXT,parent INTEGER);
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
        $row['moderate']=$mod;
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
    respond(['items'=>$rows,'networks'=>array_keys($networks)]);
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
} else {
    $key=field('id');
    $item=queryDb('SELECT * FROM initiatives WHERE id=? AND brand=?',[$key,$brand])->fetch();
    if (!$item) fail('Elemento no disponible.',404);
    if ($action==='moderar') {
        if (!$allowed($item['scope']) || $item['author']===$id) fail('Se requiere otro moderador autorizado.',403);
        queryDb('UPDATE initiatives SET state=? WHERE id=?',[choice('estado',['visible','retirado']),$key]);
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
