<?php
if (!isset($global,$member) || !$member) {http_response_code(403);exit;}
if (!$global) fail('Sin permiso.',403);
$start=field('desde',10,true) ?: '2000-01-01';
$end=field('hasta',10,true) ?: '9999-12-31';
foreach([$start,$end] as $date) if (!preg_match('/^\d{4}-\d\d-\d\d$/D',$date) || date('Y-m-d',strtotime($date)?:0)!==$date) fail('Revisa las fechas.');
if($start>$end) fail('Intervalo inválido.');
$town=field('ciudad',5,true);
if($town!=='' && !preg_match('/^\d{5}$/D',$town)) fail('Municipio inválido.');
$zone=$town?'Colombia/'.substr($town,0,2).'/'.$town:'';
$filter=$zone?' AND a.scope=?':'';
$args=[$brand,$start,$end];
if($zone)$args[]=$zone;
$data=queryDb("SELECT count(DISTINCT a.id) jornadas,count(t.user) inscripciones,count(DISTINCT CASE WHEN t.hours>0 THEN t.user END) activos,coalesce(sum(t.hours),0) horas,count(CASE WHEN a.kind='Formación' AND t.hours>0 THEN 1 END) formaciones FROM activities a LEFT JOIN attendance t ON t.activity=a.id WHERE a.brand=? AND a.day BETWEEN ? AND ?".$filter,$args)->fetch();
$members=queryDb("SELECT count(*) FROM memberships m JOIN users u ON u.id=m.user WHERE m.brand=? AND date(m.created) BETWEEN ? AND ? AND (?='' OR json_extract(u.profile,'$.municipio')=?)",[$brand,$start,$end,$town,$town])->fetchColumn();
if($town && ($members<5 || $data['activos']<5)) respond(['restricted'=>true]);
$data['vinculaciones']=$members;
if(!$town){
    $tables=$db->query("SELECT name FROM sqlite_master WHERE type='table'")->fetchAll(PDO::FETCH_COLUMN);
    if(in_array('contests',$tables,true)){
        $data['concursos vigentes']=queryDb("SELECT count(*) FROM contests WHERE brand=? AND status='Publicado' AND date('now','-5 hours') BETWEEN start AND end",[$brand])->fetchColumn();
        $data['premios disponibles']=queryDb("SELECT coalesce(sum(stock),0) FROM prizes WHERE brand=? AND start<=date('now','-5 hours')",[$brand])->fetchColumn();
    }
    if(in_array('cms_media',$tables,true))$data['biblioteca total MB']=round($db->query('SELECT sum(bytes) FROM cms_media')->fetchColumn()/1048576,2);
    if(in_array('initiatives',$tables,true))$data['equipos visibles']=queryDb("SELECT count(*) FROM initiatives WHERE brand=? AND kind='Equipo' AND state='visible'",[$brand])->fetchColumn();
    foreach(['reconocimientos'=>"SELECT count(*) FROM earned e JOIN goals g ON g.id=e.goal WHERE g.brand=? AND date(e.created) BETWEEN ? AND ?",'contenidos'=>"SELECT count(DISTINCT p.id) FROM cms_posts p JOIN cms_dest d ON d.post=p.id WHERE d.brand=? AND p.live=1 AND date(p.updated) BETWEEN ? AND ?"] as $key=>$sql){
        if($key==='contenidos' && !$db->query("SELECT 1 FROM sqlite_master WHERE name='cms_posts'")->fetchColumn())continue;
        $data[$key]=queryDb($sql,$args)->fetchColumn();
    }
}
queryDb('INSERT INTO audit(actor,action,target) VALUES(?,?,?)',[$id,'indicadores',$brand.'/'.$town.'/'.$start.'/'.$end]);
respond(['metrics'=>$data]);
