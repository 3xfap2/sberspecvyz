param(
  [string]$Origin="http://127.0.0.1:4173",
  [string]$Tools="$env:ANDROID_HOME/build-tools/36.1.0",
  [string]$Platform="$env:ANDROID_HOME/platforms/android-35/android.jar",
  [string]$KeyPath="$HOME/.android/igrolab-local.p12"
)
$ErrorActionPreference="Stop"
if ($Origin -cnotmatch '^https://[a-zA-Z0-9.-]+(:\d{1,5})?$' -and $Origin -ne "http://127.0.0.1:4173"){throw "Use HTTPS origin or the development loopback address"}
$java="$env:JAVA_HOME/bin"
$kotlin="$env:KOTLIN_HOME/lib"
$dir=Join-Path $PSScriptRoot ("build/"+[guid]::NewGuid().ToString("N"))
[void][IO.Directory]::CreateDirectory("$dir/res/values")
[void][IO.Directory]::CreateDirectory("$dir/dex")
Copy-Item "$PSScriptRoot/res/*" "$dir/res" -Recurse -Force
[IO.File]::WriteAllText("$dir/res/values/server.xml",'<resources><string name="origin" translatable="false">'+$Origin+'</string></resources>')
function Invoke-BuildStep($exe) {
  & $exe @args
  if ($LASTEXITCODE -ne 0) {throw "Build step failed: $exe"}
}
Invoke-BuildStep "$Tools/aapt2.exe" compile --dir "$dir/res" -o "$dir/res.zip"
$web=Join-Path $PSScriptRoot '../public'
[void][IO.Directory]::CreateDirectory("$dir/assets/assets/3d")
[void][IO.Directory]::CreateDirectory("$dir/assets/vendor")
foreach($file in @('offline.html','sky.html','credits.html','design.css','offline.css','music.js','device.js','*.mjs')){
  Copy-Item -Path "$web/$file" -Destination "$dir/assets"
}
Copy-Item -Path "$web/assets/nunito*.woff2" -Destination "$dir/assets/assets"
Copy-Item -Path "$web/assets/3d/*.glb" -Destination "$dir/assets/assets/3d"
Copy-Item -Path "$web/vendor/*.js","$web/vendor/*.mjs" -Destination "$dir/assets/vendor"
Invoke-BuildStep "$Tools/aapt2.exe" link -I $Platform --manifest "$PSScriptRoot/AndroidManifest.xml" --java $dir -o "$dir/resources.apk" "$dir/res.zip"
Invoke-BuildStep "$java/javac.exe" --release 8 -d $dir "$dir/ru/igrolab/studio/R.java"
Invoke-BuildStep "$java/java.exe" -cp "$kotlin/*" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-reflect -no-stdlib -jvm-target 1.8 -classpath "$Platform;$dir;$kotlin/kotlin-stdlib.jar" -d "$dir/app.jar" "$PSScriptRoot/MainActivity.kt"
Invoke-BuildStep "$java/jar.exe" uf "$dir/app.jar" -C $dir ru
Invoke-BuildStep "$java/java.exe" -cp "$Tools/lib/d8.jar" com.android.tools.r8.D8 --min-api 26 --lib $Platform --output "$dir/dex" "$dir/app.jar" "$kotlin/kotlin-stdlib.jar"
Invoke-BuildStep "$java/jar.exe" uf "$dir/resources.apk" -C "$dir/dex" classes.dex -C "$dir" assets
Invoke-BuildStep "$Tools/zipalign.exe" -f -p 4 "$dir/resources.apk" "$dir/aligned.apk"
if (!(Test-Path -LiteralPath $KeyPath)) {
  [void][IO.Directory]::CreateDirectory((Split-Path $KeyPath))
  Invoke-BuildStep "$java/keytool.exe" -genkeypair -keystore $KeyPath -alias igrolab -keyalg RSA -keysize 2048 -validity 3650 -dname "CN=Igrolab Local Debug" -storepass android
}
Invoke-BuildStep "$java/java.exe" -jar "$Tools/lib/apksigner.jar" sign --ks $KeyPath --ks-pass pass:android --out "$dir/Igrolab-debug.apk" "$dir/aligned.apk"
Invoke-BuildStep "$java/java.exe" -jar "$Tools/lib/apksigner.jar" verify --verbose "$dir/Igrolab-debug.apk"
# Check the exact paths used by AssetManager, including forward slashes on Windows.
Add-Type -AssemblyName System.IO.Compression.FileSystem
$apk=[IO.Compression.ZipFile]::OpenRead("$dir/Igrolab-debug.apk")
try {
  foreach($asset in Get-ChildItem "$dir/assets" -File -Recurse) {
    $name=$asset.FullName.Substring($dir.Length+1).Replace('\','/')
    $entry=$apk.GetEntry($name)
    if(!$entry -or $entry.Length -ne $asset.Length){throw "Missing or incomplete APK entry $name"}
  }
} finally { $apk.Dispose() }
Copy-Item "$dir/Igrolab-debug.apk" "$PSScriptRoot/build/Igrolab-debug.apk" -Force
