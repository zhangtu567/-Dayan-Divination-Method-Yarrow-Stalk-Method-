$path = "c:\Users\Lenovo\dayan-zygx\assets\scripts\dayan.js"
$lines = [System.IO.File]::ReadAllLines($path, [System.Text.Encoding]::UTF8)
for ($i = 672; $i -lt 676; $i++) {
    Write-Host "Line $($i+1): $($lines[$i])"
}
