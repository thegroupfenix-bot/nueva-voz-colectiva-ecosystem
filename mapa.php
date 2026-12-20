<?php
if (!isset($member,$brand,$action) || !$member || $brand!=='42' || $action!=='mapa') {http_response_code(404);exit;}
$db->exec('CREATE TABLE IF NOT EXISTS municipal_public(activity INTEGER PRIMARY KEY REFERENCES activities(id) ON DELETE CASCADE)');
$summary=[];
foreach(queryDb("SELECT json_extract(u.profile,'$.municipio') code,count(*) total FROM users u JOIN memberships m ON m.user=u.id WHERE m.brand='42' AND json_extract(u.profile,'$.departamento')='76' AND lower(json_extract(u.profile,'$.pais'))='colombia' GROUP BY code HAVING count(*)>=5")->fetchAll() as $row){
    if(preg_match('/^76[0-9]{3}$/D',(string)$row['code'])) $summary[$row['code']]=['volunteers'=>(int)$row['total']];
}
foreach(queryDb("SELECT substr(a.scope,13) code,sum(t.hours) hours FROM activities a JOIN attendance t ON t.activity=a.id JOIN municipal_public m ON m.activity=a.id WHERE a.brand='42' AND a.day<=date('now','-5 hours') AND t.hours>0 GROUP BY a.scope HAVING count(DISTINCT t.user)>=5")->fetchAll() as $row){
    if(isset($summary[$row['code']])) $summary[$row['code']]['hours']=$row['hours'];
}
$local=[];
if (preg_match('~^Colombia/76/76[0-9]{3}$~D',$zones[3]) && $db->query("SELECT 1 FROM sqlite_master WHERE type='table' AND name='initiatives'")->fetchColumn()) {
    $local=queryDb("SELECT kind,title FROM initiatives WHERE brand='42' AND scope=? AND kind IN ('Equipo','Reto','Propuesta') AND state='visible' AND parent IS NULL AND date('now','-5 hours') BETWEEN start AND end ORDER BY id DESC LIMIT 20",[$zones[3]])->fetchAll();
}
respond(['summary'=>$summary,'local'=>$local,'activities'=>queryDb("SELECT substr(scope,13) AS code,title,day,kind FROM activities JOIN municipal_public ON activity=id WHERE brand='42' AND day>=? AND NOT EXISTS(SELECT 1 FROM schedules WHERE schedules.activity=activities.id AND release>date('now','-5 hours')) ORDER BY day",[gmdate('Y-m-d',time()-18000)])->fetchAll()]);
