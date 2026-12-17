<?php
if (PHP_SAPI!=='cli') exit;
$_SERVER['REMOTE_ADDR']='127.0.0.1';
$db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$db->exec("CREATE TABLE programs(id,name);INSERT INTO programs VALUES('42','Somos 42');
CREATE TABLE memberships(user,brand);INSERT INTO memberships VALUES('u','42');
CREATE TABLE activities(id,brand,day);INSERT INTO activities VALUES(1,'42','2026-12-01');
CREATE TABLE attendance(activity,hours,certificate);INSERT INTO attendance VALUES(1,3,'aaaaaaaaaaaaaaaaaaaaaaaa');");
function queryDb($sql,$args){global $db;$st=$db->prepare($sql);$st->execute($args);return $st;}
function limitRequests(...$args){}
function field(...$args){global $token;return $token;}
function respond($row){throw new Exception(json_encode($row));}
function fail($message,$code){throw new Exception('fail',$code);}
$id='u';$brand='42';$member=true;$action='panel';
$file=__DIR__.'/../portal/credenciales.php';
require $file;
$first=$pass;
foreach (['consultar','renovar','consultar','certificado'] as $i=>$mode) {
    $action=$i===3?'consultar':$mode;
    $token=$i===3?str_repeat('a',24):$first;
    try {require $file;exit(1);} catch(Exception $e){
        $data=json_decode($e->getMessage(),true);
        if (!match($i){
            0=>count($data)===2 && $data['programa']==='Somos 42',
            1=>$data['ok'],
            2=>$e->getCode()===404,
            3=>$data['horas']===3
        }) exit(1);
    }
}
echo "PASS carné, invalidación y certificado\n";
