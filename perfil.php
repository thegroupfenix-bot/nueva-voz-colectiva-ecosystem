<?php
if (!isset($user,$db,$id,$profile,$action)) {http_response_code(404);exit;}
limitRequests('perfil:'.$id,15);
if ($action==='perfil') {
    foreach (['intereses','disponibilidad'] as $key) $profile[$key]=field($key,120);
    queryDb('UPDATE users SET profile=? WHERE id=?',[json_encode($profile,JSON_THROW_ON_ERROR),$id]);
    respond(['ok'=>true]);
}
$db->exec('CREATE TABLE IF NOT EXISTS portraits(user TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,jpeg TEXT NOT NULL)');
if ($action==='quitarFoto') {
    queryDb('DELETE FROM portraits WHERE user=?',[$id]);
    respond(['ok'=>true]);
}
if (field('version')!==$version || field('acepto')!=='si') fail('Confirma el uso de la foto.');
if (!function_exists('imagecreatefromstring') || !function_exists('imagejpeg')) fail('La edición de fotografías requiere GD en el servidor.',503);
$encoded=$_POST['jpeg']??null;
if (!is_string($encoded) || strlen($encoded)>350000) fail('Foto demasiado grande.');
$bytes=base64_decode($encoded,true);
$size=$bytes ? @getimagesizefromstring($bytes) : false;
if (!$size || $size[2]!==IMAGETYPE_JPEG || $size[0]!==480 || $size[1]!==480) fail('Usa una fotografía válida y ajusta el recorte.');
$image=@imagecreatefromstring($bytes);
if (!$image) fail('No se pudo leer la foto.');
ob_start();
$ok=imagejpeg($image,null,88);
$clean=ob_get_clean();
if (!$ok || !$clean || strlen($clean)>262144) fail('No se pudo procesar la foto.');
$db->beginTransaction();
queryDb('INSERT OR REPLACE INTO portraits(user,jpeg) VALUES(?,?)',[$id,base64_encode($clean)]);
queryDb('INSERT INTO decisions(subject,purpose,accepted,policy) VALUES(?,?,1,?)',[$id,'foto',$version]);
$db->commit();
respond(['ok'=>true]);
