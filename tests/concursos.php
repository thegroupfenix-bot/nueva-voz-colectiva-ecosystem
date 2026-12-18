<?php
if(PHP_SAPI!=='cli')exit;
$db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
require __DIR__.'/../portal/esquema.php';
function queryDb($sql,$params=[]){global $db;$s=$db->prepare($sql);$s->execute($params);return $s;}
function field($k,...$a){return $_POST[$k]??'';}
function choice($k,$opts){return field($k);}
function fail($m,$status=422){global $db;if($db->inTransaction())$db->rollBack();throw new RuntimeException($m,$status);}
function respond($value){global $response;$response=$value;throw new RuntimeException('ok',200);}
function runContest($cmd,$params=[],$expected=200,$actor='admin',$brand='42'){
    global $db,$dir,$response,$version;
    $_POST=$params;$id=$actor;$global=$id==='admin';$member=true;$profile=['pais'=>'Colombia','municipio'=>'76834'];$action='concurso'.$cmd;
    try{require __DIR__.'/../portal/concursos.php';}catch(RuntimeException $e){
        if($e->getCode()!==$expected)throw $e;
        return $response;
    }
    throw new Exception('No hubo respuesta');
}
$dir=sys_get_temp_dir().'/concursos-'.bin2hex(random_bytes(8));mkdir($dir,0700);
$version=hash('sha256','test');
try{
foreach(['admin','jury','one','two'] as $actor){
    queryDb('INSERT INTO users(id) VALUES(?)',[$actor]);
    queryDb("INSERT INTO memberships(user,brand) VALUES(?,'42')",[$actor]);
}
$today=gmdate('Y-m-d',time()-18000);
$base=['titulo'=>'Demo','inicio'=>$today,'cantidad'=>'10','tipo'=>'Digital','jurados'=>'jury','criterios'=>'Idea','categorias'=>'General','premio'=>'1','fin'=>$today];
runContest('Premio',$base,403,'one');
runContest('Premio',$base);
runContest('Crear',$base+['zonas'=>'11'],422);
for($i=0;$i<11;$i++)runContest('Crear',$base);
$key=['concurso'=>'1'];
runContest('Estado',$key+['estado'=>'Publicado'],422);
file_put_contents($dir.'/concursos.sha256',$version);
for($i=1;$i<=11;$i++)runContest('Estado',['concurso'=>(string)$i,'estado'=>'Publicado'],$i===11?422:200);
if(count(runContest('Lista',[],200,'one')['list'])!==10)throw new Exception('capacity');
if(runContest('Lista',[],200,'one','nvc')['list'])throw new Exception('cross-brand');
runContest('Inscribir',$key+['categoria'=>'General','acepto'=>'si','version'=>$version],200,'one');
$entry=$key+['entrada'=>'1'];
runContest('Moderar',$entry+['estado'=>'Aprobado']);
queryDb("UPDATE contests SET end='2000-01-01' WHERE id=1");
runContest('Puntuar',$entry+['nota0'=>'100'],403,'two');
runContest('Puntuar',$entry+['nota0'=>'90'],200,'jury');
runContest('Adjudicar',$entry);
runContest('Estado',$key+['estado'=>'Finalizado']);
if(!runContest('Lista',[],200,'one')['list'][9]['entries'][0]['prize'])throw new Exception('winner');
echo 'PASS concursos';
}finally{if(is_file($dir.'/concursos.sha256'))unlink($dir.'/concursos.sha256');rmdir($dir);}
