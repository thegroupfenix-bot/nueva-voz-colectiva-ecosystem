<?php
if (PHP_SAPI!=='cli') exit;
$db=new PDO('sqlite::memory:');
$db->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE,PDO::FETCH_ASSOC);
require __DIR__.'/../portal/esquema.php';
function field($k,...$ignored){return $_POST[$k]??'';}
function choice($k,$list){if (!in_array(field($k),$list,true))fail('opción');return field($k);}
function fail($message,$status=422){global $db;if ($db->inTransaction()) $db->rollBack();throw new Exception($message,$status);}
function respond($result){throw new Exception(json_encode($result),200);}
function queryDb($sql,$args=[]){global $db;$q=$db->prepare($sql);$q->execute($args);return $q;}
function request($action,$global=false,$town='76834',$brand='nvc',$expected=200){
 global $db;
 $profile=['departamento'=>substr($town,0,2),'municipio'=>$town,'pais'=>'Colombia'];
 $member=true;$dir=sys_get_temp_dir();$id='test';
 try {require __DIR__.'/../portal/centro.php';}catch(Exception $err){
 if($err->getCode()!==$expected) throw $err;
 return json_decode($err->getMessage(),true);
 }
 throw new Exception('No response');
}
$_POST=['datos'=>json_encode(['programs'=>['nvc','42'],'zones'=>['M76834'],'assets'=>[]]),'titulo'=>'Prueba','detalle'=>'Registro','tipo'=>'Noticias','publicar'=>'1'];
request('cmsGuardar',false,'76834','nvc',403);
request('cmsGuardar',true);
foreach(['nvc','42'] as $space){
 if(count(request('cmsNoticias',false,'76834',$space)['items'])!==1)throw new Exception('Missing');
 if(request('cmsNoticias',false,'76001',$space)['items'])throw new Exception('Wrong destination');
}
$_POST+=['post'=>'1','revision'=>'1'];$_POST['publicar']='0';
request('cmsGuardar',true);request('cmsGuardar',true,'76834','nvc',409);
if(request('cmsNoticias')['items'])throw new Exception('Draft');
request('cmsBiblioteca',false,'76834','nvc',403);
request('cmsLista',false,'76834','nvc',403);
echo "PASS CMS\n";
