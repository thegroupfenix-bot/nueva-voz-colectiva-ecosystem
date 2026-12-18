<?php
if (!isset($member,$brand,$id,$action,$db) || !$member) {http_response_code(404);exit;}
$db->exec(<<<'SQL'
CREATE TABLE IF NOT EXISTS red_codes(
 brand TEXT, owner TEXT REFERENCES users(id) ON DELETE CASCADE,
 digest TEXT UNIQUE, expiry INTEGER, PRIMARY KEY(brand,owner));
CREATE TABLE IF NOT EXISTS red_links(
 ref TEXT PRIMARY KEY, brand TEXT, sender TEXT REFERENCES users(id) ON DELETE CASCADE,
 recipient TEXT REFERENCES users(id) ON DELETE CASCADE, accepted INTEGER DEFAULT 0,
 created TEXT DEFAULT CURRENT_TIMESTAMP, CHECK(sender<>recipient));
CREATE UNIQUE INDEX IF NOT EXISTS red_pair ON red_links(brand,min(sender,recipient),max(sender,recipient));
SQL);
$now=time();
if ($action==='red') {
    $links=queryDb('SELECT ref,accepted,red_links.created,sender=? AS outgoing FROM red_links
        JOIN memberships a ON a.user=sender AND a.brand=red_links.brand
        JOIN memberships b ON b.user=recipient AND b.brand=red_links.brand
        WHERE red_links.brand=? AND (sender=? OR recipient=?) ORDER BY red_links.created DESC',[$id,$brand,$id,$id])->fetchAll();
    $teams=[];
    if(queryDb("SELECT count(*) FROM sqlite_master WHERE type='table' AND name IN ('participation','initiatives')")->fetchColumn()===2){
        $teams=queryDb("SELECT i.title,i.start,i.end,i.kind FROM initiatives i
            JOIN participation p ON p.initiative=i.id
            WHERE p.user=? AND i.brand=? AND i.state='visible' AND i.kind='Equipo'
            ORDER BY i.start DESC",[$id,$brand])->fetchAll();
    }
    respond(['links'=>$links,'teams'=>$teams]);
}
limitRequests('red:'.$id,20);
$db->beginTransaction();
queryDb('DELETE FROM red_codes WHERE expiry<=?',[$now]);
if($action==='redCodigo'){
    $code=bin2hex(random_bytes(16));
    queryDb('INSERT OR REPLACE INTO red_codes VALUES(?,?,?,?)',[$brand,$id,hash('sha256',$code),$now+900]);
    $db->commit();
    respond(['code'=>$code]);
}
if($action==='redSolicitar'){
    $digest=hash('sha256',strtolower(field('codigo',32)));
    $other=queryDb('SELECT owner FROM red_codes c JOIN memberships m ON c.owner=m.user AND c.brand=m.brand
        WHERE c.brand=? AND digest=? AND expiry>? AND owner<>?',[$brand,$digest,$now,$id])->fetchColumn();
    if(!$other)fail('El código no está disponible en este espacio.');
    $ref=bin2hex(random_bytes(16));
    if(!queryDb('INSERT OR IGNORE INTO red_links(ref,brand,sender,recipient) VALUES(?,?,?,?)',[$ref,$brand,$id,$other])->rowCount())
        fail('Ya existe una conexión o solicitud.',409);
    queryDb('DELETE FROM red_codes WHERE digest=?',[$digest]);
} elseif($action==='redAceptar'){
    $ref=field('ref',32);
    if(!queryDb('UPDATE red_links SET accepted=1 WHERE ref=? AND recipient=? AND brand=? AND accepted=0',[$ref,$id,$brand])->rowCount())
        fail('Solicitud no disponible.',403);
} elseif($action==='redQuitar'){
    $ref=field('ref',32);
    if(!queryDb('DELETE FROM red_links WHERE ref=? AND brand=? AND (sender=? OR recipient=?)',[$ref,$brand,$id,$id])->rowCount())
        fail('Conexión no disponible.',403);
} else fail('Operación no disponible.',400);
queryDb('INSERT INTO audit(actor,action,target) VALUES(?,?,?)',[$id,$action,$brand.'/red/'.$ref]);
$db->commit();
respond(['ok'=>true]);
