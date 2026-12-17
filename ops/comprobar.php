<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') {http_response_code(404); exit;}
ini_set('display_errors','0');
umask(0077);
function check(bool $ok,string $label):void {
    echo ($ok?'OK ':'FALLO ').$label.PHP_EOL;
    if (!$ok) throw new RuntimeException();
}
$stage='sistema';
try {
    $dir=__DIR__;
    check(PHP_VERSION_ID>=80200,'PHP CLI '.PHP_VERSION);
    foreach (['pdo_sqlite','openssl','session','filter'] as $ext) check(extension_loaded($ext),$ext);
    $windows=PHP_OS_FAMILY==='Windows';
    check(!preg_match('~/(public_html|www|htdocs)(/|$)~i',str_replace('\\','/',$dir)),'Ruta privada');
    if (!$windows) check((fileperms($dir)&0777)===0700,'Directorio 0700');
    $stage='escritura SQLite';
    $file=$dir.'/.probe-'.bin2hex(random_bytes(12));
    try {
        $db=new PDO('sqlite:'.$file);
        $db->exec('CREATE TABLE probe(n INTEGER); INSERT INTO probe VALUES(17)');
        $db=null;
        $db=new PDO('sqlite:'.$file);
        check($db->query('SELECT n FROM probe')->fetchColumn()===17,'Escritura, cierre y lectura SQLite');
    } finally {
        $db=null;
        if (is_file($file)) unlink($file);
    }
    $stage='dependencias';
    require $dir.'/vendor/autoload.php';
    check(class_exists(PHPMailer\PHPMailer\PHPMailer::class),'PHPMailer');
    if (($argv[1]??'')==='--local') {echo "SMTP omitido\n";exit;}
    $stage='permisos del secreto';
    $secret=$dir.'/smtp.secret';
    check(!$windows && is_file($secret) && !is_link($secret) && (fileperms($secret)&0777)===0600,'Secreto 0600');
    $key=trim(file_get_contents($secret));
    check($key!=='','Secreto presente');
    $stage='SMTP TLS 465 y autenticación';
    $m=new PHPMailer\PHPMailer\PHPMailer(true);
    $m->isSMTP();
    $m->Host='smtp.hostinger.com';
    $m->Port=465;
    $m->SMTPSecure='ssl';
    $m->SMTPAuth=true;
    $m->Timeout=12;
    $m->Username='noreply@corporacionnuevavozcolectiva.org';
    $m->Password=$key;
    $m->SMTPDebug=0;
    check($m->smtpConnect(),'SMTP autenticado, sin enviar correo');
    $m->smtpClose();
} catch (Throwable $error) {
    fwrite(STDERR,"Verificación detenida en ".$stage.PHP_EOL);
    exit(1);
}
