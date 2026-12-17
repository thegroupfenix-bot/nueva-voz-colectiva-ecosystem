<?php
if (!isset($db,$action)) {http_response_code(404);exit;}
$db->exec('CREATE TABLE IF NOT EXISTS passes(user TEXT,brand TEXT,token TEXT UNIQUE,PRIMARY KEY(user,brand))');
if ($action==='consultar') {
    limitRequests('consulta:'.$_SERVER['REMOTE_ADDR'],20);
    $token=field('folio',64);
    if (!preg_match('/^[0-9a-f]{24,64}$/D',$token)) fail('Folio no válido.');
    $row=queryDb('SELECT p.name AS programa FROM passes c JOIN memberships m ON m.user=c.user AND m.brand=c.brand JOIN programs p ON p.id=m.brand WHERE c.token=?',[$token])->fetch();
    if ($row) respond(['tipo'=>'Carné vigente']+$row);
    $row=queryDb('SELECT p.name AS programa,a.day AS fecha,t.hours AS horas FROM attendance t JOIN activities a ON a.id=t.activity JOIN programs p ON p.id=a.brand WHERE t.certificate=? AND t.hours>0',[$token])->fetch();
    if (!$row) fail('Folio no encontrado o revocado.',404);
    respond(['tipo'=>'Certificado válido']+$row);
}
if (!isset($member) || !$member) fail('Sin autorización.',403);
if ($action==='renovar') {
    queryDb('DELETE FROM passes WHERE user=? AND brand=?',[$id,$brand]);
    respond(['ok'=>true]);
}
queryDb('INSERT OR IGNORE INTO passes VALUES(?,?,?)',[$id,$brand,bin2hex(random_bytes(24))]);
$pass=queryDb('SELECT token FROM passes WHERE user=? AND brand=?',[$id,$brand])->fetchColumn();
