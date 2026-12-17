<?php
declare(strict_types=1);
if (PHP_SAPI!=='cli') exit(1);
umask(0077);
ini_set('display_errors','0');
$dir=__DIR__;
$secretPath=$dir.'/smtp.secret';
$web=realpath($dir.'/../public_html');
if (!$web || !is_file($web.'/esquema.php') || is_link($dir.'/voluntariado.sqlite')
    || str_starts_with($dir,$web) || preg_match('~/public_html(/|$)~i',$dir)
    || (PHP_OS_FAMILY!=='Windows' && (fileperms($dir)&0777)!==0700)) exit(2);
$lock=fopen($dir.'/jobs.lock','c');
if (!$lock || !flock($lock,LOCK_EX|LOCK_NB)) exit(3);
$db=new PDO('sqlite:'.$dir.'/voluntariado.sqlite',null,null,[PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
require $web.'/esquema.php';
if (($argv[1]??'')==='--migrate') {echo "Esquema listo\n";exit;}
if (($argv[1]??'')!=='--run') exit(4);
require $dir.'/vendor/autoload.php';
require $web.'/correo.php';
function queryDb(string $sql,array $args=[]):PDOStatement {
    global $db;
    $st=$db->prepare($sql);
    $st->execute($args);
    return $st;
}
function enqueue(string $ref,string $brand,string $uid,string $kind,string $body,int $expiry):void {
    queryDb('INSERT OR IGNORE INTO outbox(ref,brand,user,kind,body,due,expiry) VALUES(?,?,?,?,?,?,?)',
        [$ref,$brand,$uid,$kind,$body,time(),$expiry]);
}
$today=new DateTimeImmutable('today',new DateTimeZone('America/Bogota'));
$tomorrow=$today->modify('+1 day');
foreach (['nvc','42'] as $brand) {
    $tasks=queryDb('SELECT task,enabled FROM tasks WHERE brand=?',[$brand])->fetchAll(PDO::FETCH_KEY_PAIR);
    if (!empty($tasks['recordatorios'])) {
        foreach (queryDb("SELECT a.id,a.title,t.user FROM activities a JOIN attendance t ON a.id=t.activity JOIN users u ON u.id=t.user JOIN memberships m ON m.user=u.id AND m.brand=a.brand WHERE a.brand=? AND a.day=? AND u.privacy='avisos de jornadas'",[$brand,$tomorrow->format('Y-m-d')]) as $a) {
            enqueue('meeting/'.$a['id'].'/'.$a['user'],$brand,$a['user'],'encuentro','Mañana tienes una jornada inscrita. Consulta el calendario privado.',$tomorrow->getTimestamp());
        }
    }
    $db->beginTransaction();
    $metrics=[];
    foreach (queryDb('SELECT t.*,a.kind FROM attendance t JOIN activities a ON a.id=t.activity JOIN memberships m ON m.user=t.user AND m.brand=a.brand WHERE a.brand=? AND t.hours>0 AND a.day<=?',[$brand,$today->format('Y-m-d')]) as $a) {
        $uid=$a['user'];
        $metrics[$uid]??=array_fill_keys(['Horas','Jornadas','Formación','Aporte','Coordinación'],0);
        $metrics[$uid]['Horas']+=$a['hours'];
        $metrics[$uid]['Jornadas']++;
        if (isset($metrics[$uid][$a['kind']])) $metrics[$uid][$a['kind']]++;
        if (!empty($tasks['certificados']) && !$a['certificate'] &&
            queryDb('UPDATE attendance SET certificate=? WHERE activity=? AND user=? AND certificate IS NULL',[bin2hex(random_bytes(12)),$a['activity'],$uid])->rowCount()) {
            $ref='certificate/'.$a['activity'].'/'.$uid;
            queryDb("INSERT INTO audit(actor,action,target) VALUES('cron','certificar',?)",[$ref]);
            enqueue($ref,$brand,$uid,'certificar','Hay un nuevo certificado disponible en tu panel.',time()+604800);
        }
    }
    if (!empty($tasks['reconocimientos'])) {
        foreach (queryDb('SELECT * FROM rules WHERE brand=?',[$brand]) as $rule) foreach ($metrics as $uid=>$values) {
            if (($values[$rule['metric']]??0)<$rule['minimum']) continue;
            if (queryDb('INSERT OR IGNORE INTO milestones(brand,user,rule) VALUES(?,?,?)',[$brand,$uid,$rule['id']])->rowCount())
                enqueue('award/'.$rule['id'].'/'.$uid,$brand,$uid,'medalla','Has alcanzado una meta. Consulta tu reconocimiento en el panel.',time()+604800);
        }
    }
    $db->commit();
}
queryDb("UPDATE outbox SET state='expired' WHERE state='pending' AND expiry<=?",[time()]);
$kinds=['certificar'=>'certificados','medalla'=>'reconocimientos','encuentro'=>'recordatorios'];
foreach (queryDb("SELECT q.*,u.email,u.privacy FROM outbox q JOIN users u ON u.id=q.user JOIN memberships m ON m.brand=q.brand AND m.user=q.user WHERE q.state='pending' AND due<=? ORDER BY due LIMIT 20",[time()])->fetchAll() as $job) {
    if (!queryDb('SELECT enabled FROM tasks WHERE brand=? AND task=?',[$job['brand'],$kinds[$job['kind']]])->fetchColumn()) continue;
    if ($job['kind']==='encuentro' && $job['privacy']!=='avisos de jornadas') {
        queryDb("UPDATE outbox SET state='cancelled' WHERE ref=?",[$job['ref']]);continue;
    }
    if (!queryDb("UPDATE outbox SET state='sending',attempts=attempts+1 WHERE ref=? AND state='pending'",[$job['ref']])->rowCount()) continue;
    $ok=sendMessage($job['email'],$job['body'],$job['kind'],$job['brand']);
    queryDb('UPDATE outbox SET state=?,due=? WHERE ref=?',[$ok?'accepted':($job['attempts']>=2?'failed':'pending'),time()+900*(1+$job['attempts']),$job['ref']]);
}
queryDb('DELETE FROM limits WHERE expires<?',[time()]);
foreach (glob($dir.'/sess_*') as $f) {
    if (is_link($f) || !is_file($f) || !preg_match('/^sess_[a-zA-Z0-9,-]+$/D',basename($f))) continue;
    if (filemtime($f)<time()-86400) unlink($f);
}
echo "Ejecución terminada\n";
