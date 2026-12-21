<?php
if(PHP_SAPI!=='cli')exit;
$db=new PDO('sqlite::memory:');
require __DIR__.'/../portal/esquema.php';
foreach(['a','b','c','d'] as $id)$db->exec("INSERT INTO users(id) VALUES('$id')");
function queryDb($sql,$values=[]){global $db;$q=$db->prepare($sql);$q->execute($values);return $q;}
function limitRequests(...$args){}
function field($key,...$args){return $_POST[$key]??'';}
function choice($key,$list){return field($key);}
function respond($data){throw new RuntimeException(json_encode($data),200);}
function fail($message,$status=422){global $db;if($db->inTransaction())$db->rollBack();throw new RuntimeException($message,$status);}
function chat($id,$cmd,$data=[],$expected=200){
    global $db;
    $member=true;$brand='42';$action='conecta'.$cmd;$version='v1';$global=$id==='d';
    $zones=[3=>'Colombia/76/'.($id==='c'?'76001':'76834')];
    $_POST=$data+['version'=>$version];
    try{require __DIR__.'/../portal/conecta.php';}
    catch(RuntimeException $e){
        if($e->getCode()!==$expected)throw $e;
        return json_decode($e->getMessage(),true);
    }
    throw new Exception('Sin respuesta');
}
function check($ok){if(!$ok)throw new Exception('Prueba fallida');}
chat('a','Enviar',['texto'=>'Prueba'],422);
chat('a','Enviar',['texto'=>'Prueba','acepto'=>'si']);
check(!chat('c','Lista')['items']);
$messages=chat('b','Lista')['items'];
check(count($messages)===1&&!isset($messages[0]['author']));
$ref=['ref'=>'1'];
chat('c','Reportar',$ref,404);
chat('b','Bloquear',$ref);
check(!chat('b','Lista')['items']);
chat('b','Desbloquear',$ref);
check(count(chat('b','Lista')['items'])===1);
chat('b','Reportar',$ref);
check(!chat('a','Lista')['items']&&!chat('a','Lista')['reports']);
check(count(chat('d','Lista')['reports'])===1);
chat('b','Moderar',$ref+['decision'=>'restaurar'],404);
chat('d','Moderar',$ref+['decision'=>'restaurar']);
chat('a','Retirar',$ref);
check(!chat('b','Lista')['items']);
echo "PASS Conecta, consentimiento, aislamiento, bloqueos, reportes y moderación\n";
