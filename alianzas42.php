<?php
if (!isset($db,$action)) {http_response_code(404);exit;}
$db->exec("CREATE TABLE IF NOT EXISTS sponsors42(
 ref TEXT PRIMARY KEY REFERENCES contacts(id) ON DELETE CASCADE,
 town TEXT,format TEXT,state TEXT DEFAULT 'Recibida',event INTEGER REFERENCES activities(id) ON DELETE SET NULL,
 note TEXT DEFAULT '', revision INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS agenda42_public(activity INTEGER PRIMARY KEY REFERENCES activities(id) ON DELETE CASCADE)");
if ($action==='contacto') return;
if (!$global || !$member || $brand!=='42') fail('Sin permiso.',403);
if ($action==='alianzas42') {
    queryDb('INSERT INTO audit(actor,action,target) VALUES(?,?,?)',[$id,'consultar-alianzas','42']);
    respond(['requests'=>queryDb("SELECT s.*,c.name,c.email,c.message,c.created FROM sponsors42 s JOIN contacts c ON c.id=s.ref ORDER BY c.created DESC")->fetchAll(PDO::FETCH_ASSOC),
        'dates'=>queryDb("SELECT a.id,a.title,a.day,substr(a.scope,13) town,p.activity AS visible,s.release FROM activities a JOIN schedules s ON s.activity=a.id LEFT JOIN agenda42_public p ON p.activity=a.id WHERE a.brand='42' AND a.scope GLOB 'Colombia/76/76[0-9][0-9][0-9]' ORDER BY a.day DESC")->fetchAll(PDO::FETCH_ASSOC)]);
}
$event=field('evento',15,true);
if ($event!=='' && (!ctype_digit($event) || !queryDb("SELECT id FROM activities WHERE brand='42' AND id=? AND scope GLOB 'Colombia/76/76[0-9][0-9][0-9]'",[$event])->fetchColumn())) fail('Revisa la jornada.');
if ($action==='visibilidad42') {
    if (!$event) fail('Selecciona una jornada.');
    $state=choice('visible',['si','no']);
    $db->beginTransaction();
    queryDb($state==='si'?'INSERT OR IGNORE INTO agenda42_public VALUES(?)':'DELETE FROM agenda42_public WHERE activity=?',[$event]);
    $ref=$event;
} else {
    $ref=field('ref',20);
    $state=choice('estado',['Recibida','En conversación','Propuesta enviada','Acuerdo confirmado','Cerrada']);
    $params=[$state,$event?:null,field('detalle',600,true),$ref,field('revision',10)];
    $db->beginTransaction();
    if (!queryDb('UPDATE sponsors42 SET state=?,event=?,note=?,revision=revision+1 WHERE ref=? AND revision=?',$params)->rowCount()) {
        $db->rollBack();
        fail('Se actualizó esta solicitud. Vuelve a cargarla.',409);
    }
}
queryDb('INSERT INTO audit(actor,action,target) VALUES(?,?,?)',[$id,$action.':'.$state,$ref]);
$db->commit();
respond(['ok'=>true]);
