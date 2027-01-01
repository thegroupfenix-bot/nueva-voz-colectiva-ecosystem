<?php
declare(strict_types=1);
// Herramienta interna. Solo se ejecuta desde la consola del servidor.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$dir = realpath(getenv('NVC_PRIVATE') ?: dirname(__DIR__).'/nvc-private');
if (!$dir || !is_file($dir.'/voluntariado.sqlite')) { fwrite(STDERR,"Almacenamiento privado no disponible.\n"); exit(1); }
$db = new PDO('sqlite:'.$dir.'/voluntariado.sqlite', null, null, [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
require __DIR__.'/esquema.php';
$cmd = $argv[1] ?? '';
if ($cmd === 'pendientes') {
    $rows=$db->query("SELECT ref,role,town,kind,name,email,detail,parent_code,created,(SELECT COUNT(*) FROM pasalo42_photos WHERE ref=pasalo42.ref) AS imagen_adjunta FROM pasalo42 WHERE status='pendiente' ORDER BY created LIMIT 100")->fetchAll();
    foreach ($rows as $row) echo json_encode($row, JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR)."\n";
    exit;
}
if ($cmd === 'imagen' && preg_match('/^[a-f0-9]{20}$/D',$argv[2]??'')) {
    $st=$db->prepare('SELECT private_file FROM pasalo42_photos WHERE ref=?');
    $st->execute([$argv[2]]);
    $file=$st->fetchColumn();
    if (!$file || !preg_match('/^[a-f0-9]{20}\.jpg$/D',$file)) { fwrite(STDERR,"Imagen no encontrada.\n"); exit(3); }
    echo $dir.'/pasalo42-fotos/'.$file."\n";
    exit;
}
if (!in_array($cmd,['confirmar','rechazar'],true) || !preg_match('/^[a-f0-9]{20}$/D',$argv[2]??'')) {
    fwrite(STDERR,"Uso: php pasalo42.php pendientes | imagen REF | confirmar REF | rechazar REF\n"); exit(2);
}
$db->beginTransaction();
$st=$db->prepare('SELECT * FROM pasalo42 WHERE ref=? AND status=?');
$st->execute([$argv[2],'pendiente']);
$row=$st->fetch();
if (!$row) { $db->rollBack(); fwrite(STDERR,"Referencia pendiente no encontrada.\n"); exit(3); }
if ($cmd==='confirmar') {
    // Un pedido de ayuda no cuenta como una acción realizada.
    if ($row['role']==='necesito') { $db->rollBack(); fwrite(STDERR,"Una solicitud de ayuda no es una acción confirmada.\n"); exit(4); }
    $code='P42-'.strtoupper(bin2hex(random_bytes(5)));
    $st=$db->prepare("UPDATE pasalo42 SET status='confirmada',code=?,reviewed=CURRENT_TIMESTAMP WHERE ref=?");
    $st->execute([$code,$row['ref']]);
    $db->commit();
    echo "Acción confirmada. Código $code. Comunícalo por canal privado si la persona desea enlazar otro gesto.\n";
} else {
    $st=$db->prepare("UPDATE pasalo42 SET status='rechazada',reviewed=CURRENT_TIMESTAMP WHERE ref=?");
    $st->execute([$row['ref']]);
    $db->commit();
    echo "Caso rechazado.\n";
}
