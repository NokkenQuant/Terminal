# Agenda a coleta da CONAB neste computador ao entrar no Windows e,
# como reserva para quando ele fica ligado por dias, domingo, segunda, quarta e sexta as 12h.
# Remover: Unregister-ScheduledTask -TaskName "duAGRO - Precos CONAB"
param([switch]$Conferir)
$ErrorActionPreference = 'Stop'

$raiz = Split-Path $PSScriptRoot -Parent
$python = (Get-Command pythonw.exe).Source
$argumentos = '"{0}\conab_to_supabase.py" --env-file "{1}\.env.local" --log-file "{1}\conab.log"' -f $PSScriptRoot, $raiz

# Espera 2 minutos para a internet conectar.
$aoEntrar = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$aoEntrar.Delay = 'PT2M'
$semanal = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday, Monday, Wednesday, Friday -At 12:00

$tarefa = @{
    Action   = New-ScheduledTaskAction -Execute $python -Argument $argumentos -WorkingDirectory $raiz
    Trigger  = $aoEntrar, $semanal
    Settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
}
if ($Conferir) {
    "$python $argumentos"
    (New-ScheduledTask @tarefa).Triggers | ForEach-Object { $_.CimClass.CimClassName }
    return
}
Register-ScheduledTask -TaskName 'duAGRO - Precos CONAB' -Description 'Atualiza os precos da CONAB no Supabase' @tarefa -Force |
    Select-Object TaskName, State
