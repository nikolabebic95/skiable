# Preview ports for developer agents. Only the orchestrator runs this.
#   ports.ps1 list            every task with a port, and whether its server is running
#   ports.ps1 assign <task>   gives the task the lowest free port
#   ports.ps1 free <task>     stops the task's server and frees the port
# <task> is a file name in the main checkout's .factory/tasks/, without .md. The port is the `port:` line at the top of that file; no line means no port.
param([Parameter(Mandatory)][ValidateSet('list', 'assign', 'free')][string]$Action, [string]$Task)

$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot
$main = (git -C $repo worktree list --porcelain | Select-Object -First 1).Substring(9)
$tasks = Join-Path $main '.factory\tasks'
$range = 5191..5199 # 5173 is the main checkout's own server, 4173 the browser tests'

function Read-Task([string]$name) {
    $file = Join-Path $tasks "$name.md"
    if (-not $name -or -not (Test-Path $file)) { throw "No task '$name' in $tasks" }
    $text = [IO.File]::ReadAllText($file)
    $front = [regex]::Match($text, '\A---\r?\n[\s\S]*?\r?\n---').Value
    if (-not $front) { throw "$file has no front matter" }
    $field = { param($key) [regex]::Match($front, "(?m)^${key}:[ \t]*(.*?)\r?$").Groups[1].Value }
    [pscustomobject]@{ Name = $name; File = $file; Text = $text; Port = [int]('0' + (& $field 'port')); State = & $field 'state'; Branch = & $field 'branch' }
}

function Get-Server([int]$port) {
    $owner = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty OwningProcess
    if ($owner) { Get-CimInstance Win32_Process -Filter "ProcessId=$owner" }
}

function Get-Worktree([string]$branch) {
    $path = ''
    foreach ($line in git -C $repo worktree list --porcelain) {
        if ($line -match '^worktree (.+)$') { $path = $Matches[1] }
        elseif ($branch -and $line -eq "branch refs/heads/$branch") { return $path.Replace('/', '\') }
    }
}

$all = @(Get-ChildItem $tasks -Filter *.md | ForEach-Object { Read-Task $_.BaseName } | Where-Object Port)

switch ($Action) {
    'list' {
        if (-not $all) { 'No ports in use.' }
        foreach ($t in $all | Sort-Object Port) {
            $server = Get-Server $t.Port
            "$($t.Port)  $($t.Name)  [$($t.State)]  " + $(if ($server) { "running, PID $($server.ProcessId)" } else { 'not running' })
        }
    }
    'assign' {
        $t = Read-Task $Task
        if ($t.Port) { "$Task already has port $($t.Port)"; break }
        $port = $range | Where-Object { $_ -notin $all.Port -and -not (Get-Server $_) } | Select-Object -First 1
        if (-not $port) { throw "No free port in $($range[0])-$($range[-1])" }
        $new = [regex]::new('(?m)^state:.*$').Replace($t.Text, { param($m) $m.Value.TrimEnd("`r") + "`nport: $port" }, 1)
        if ($new -eq $t.Text) { throw "$($t.File) has no state: line" }
        [IO.File]::WriteAllText($t.File, $new)
        "$Task has port $port"
    }
    'free' {
        $t = Read-Task $Task
        if (-not $t.Port) { "$Task has no port"; break }
        $server = Get-Server $t.Port
        if ($server) {
            $worktree = Get-Worktree $t.Branch
            if (-not $worktree -or "$($server.CommandLine)".IndexOf("$worktree\", [StringComparison]::OrdinalIgnoreCase) -lt 0) {
                throw "Port $($t.Port) is held by PID $($server.ProcessId), which doesn't look like $Task's server, so nothing was stopped: $($server.CommandLine)"
            }
            Stop-Process -Id $server.ProcessId -Force
            foreach ($i in 1..20) { if (-not (Get-Server $t.Port)) { break }; Start-Sleep -Milliseconds 250 }
            if (Get-Server $t.Port) { throw "Port $($t.Port) is still in use" }
        }
        [IO.File]::WriteAllText($t.File, [regex]::new('(?m)^port:.*\r?\n').Replace($t.Text, '', 1))
        "Port $($t.Port) is free" + $(if ($server) { "; stopped PID $($server.ProcessId)" } else { '; no server was running' })
    }
}
