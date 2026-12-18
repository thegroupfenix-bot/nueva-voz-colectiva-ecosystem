<?php
if (PHP_SAPI!=='cli') exit;
$db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$db->exec("CREATE TABLE activities(id INTEGER,brand TEXT,kind TEXT);INSERT INTO activities VALUES(1,'42','Formación');
CREATE TABLE attendance(activity INTEGER,user TEXT);INSERT INTO attendance VALUES(1,'u');");
function queryDb($sql,$args){global $db;$st=$db->prepare($sql);$st->execute($args);return $st;}
function field($k,...$x){return ['cupo'=>'1','actividad'=>'1','material'=>'Lectura','aviso'=>'1-Inscripción confirmada'][$k]??'';}
function choice(...$args){return 'Virtual';}
function respond($row){throw new Exception('ok',200);}
function fail($message,$code=422){throw new Exception('fail',$code);}
$id='u';$brand='42';$member=true;$target=1;
$file=__DIR__.'/../portal/agenda-privada.php';
$action='crear';require $file;
$events=[['id'=>1,'title'=>'Curso','joined'=>true,'hours'=>null,'certificate'=>null]];
$action='panel';require $file;
if(count($notifications)!==1 || $events[0]['remaining']!==0 || $events[0]['read']) exit(1);
$event=['id'=>1];
foreach(['inscribir'=>409,'estudiar'=>200,'leido'=>200] as $action=>$code) {
    try {require $file;exit(1);} catch(Exception $e){if($e->getCode()!==$code)exit(1);}
}
$action='panel';require $file;
if(count($notifications)!==0 || !$events[0]['read']) exit(1);
$brand='nvc';$action='estudiar';
try {require $file;exit(1);} catch(Exception $e){if($e->getCode()!==403)exit(1);}
echo "PASS cupo, lectura, notificaciones y separación de marcas\n";
