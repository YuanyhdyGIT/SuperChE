param(
    [Parameter(Mandatory=$true)][string]$JsonPath,
    [Parameter(Mandatory=$true)][string]$OutPath
)

$ErrorActionPreference = "Stop"

$absJson = [System.IO.Path]::GetFullPath($JsonPath)
$absOut = [System.IO.Path]::GetFullPath($OutPath)
$outParent = [System.IO.Path]::GetDirectoryName($absOut)
if (-not (Test-Path $outParent)) {
    New-Item -ItemType Directory -Force -Path $outParent | Out-Null
}
if (Test-Path $absOut) {
    Remove-Item -Force $absOut
}

$rawJson = Get-Content -Path $absJson -Raw -Encoding UTF8
$payload = $rawJson | ConvertFrom-Json

function Num($val, [double]$defVal) {
    if ($null -eq $val -or "$val" -eq "") { return $defVal }
    try { return [double]$val } catch { return $defVal }
}

function Str($val, [string]$defVal) {
    if ($null -eq $val -or "$val" -eq "") { return $defVal }
    return [string]$val
}

function Is-VaporLike([string]$phase) {
    $p = $phase.ToLowerInvariant()
    return ($p.Contains("gas") -or $p.Contains("steam") -or $p.Contains("hydrogen") -or $p.Contains("syngas") -or $p.Contains("vapor") -or $p.Contains("dense") -or $p.Contains("supercritical"))
}

function Normalize-Fracs([double[]]$arr) {
    $sum = 0.0
    for ($i = 0; $i -lt $arr.Length; $i++) {
        if ($arr[$i] -lt 0.0 -or [double]::IsNaN($arr[$i]) -or [double]::IsInfinity($arr[$i])) {
            $arr[$i] = 0.0
        }
        $sum += $arr[$i]
    }
    if ($sum -le 1e-9) {
        $arr[0] = 1.0
        return ,$arr
    }
    for ($i = 0; $i -lt $arr.Length; $i++) {
        $arr[$i] = $arr[$i] / $sum
    }
    return ,$arr
}

$plantId = Str $payload.plantId "AMINE_CO2CCS"
$plantCode = Str $payload.plantCode "Amine-CO2CCS"
$caseId = Str $payload.activeCaseId "NOMINAL"
$isSaf = ($plantId -eq "BIOGAS_SAF")
$isDac = ($plantId -eq "DAC_TSA")
$isNanoCu = ($plantId -eq "NANO_CU")

function Get-MassFracs($st) {
    if ($null -eq $st) {
        if ($isSaf) { return ,(Normalize-Fracs ([double[]]@(0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0))) }
        if ($isDac) { return ,(Normalize-Fracs ([double[]]@(0.0, 1.0, 0.0, 0.0))) }
        if ($isNanoCu) { return ,(Normalize-Fracs ([double[]]@(0.0, 0.0, 1.0, 0.0, 0.0, 0.0))) }
        return ,(Normalize-Fracs ([double[]]@(0.0, 1.0, 0.0, 0.0, 0.0)))
    }
    $phase = Str $st.phase "Gas"
    $sid = Str $st.id ""
    $co2 = [Math]::Max(0.0, (Num $st.co2_wtPct 0.0) / 100.0)
    $h2o = [Math]::Max(0.0, (Num $st.h2o_wtPct 0.0) / 100.0)
    $amineOrHc = [Math]::Max(0.0, (Num $st.amine_wtPct 0.0) / 100.0)
    $other = [Math]::Max(0.0, 1.0 - $co2 - $h2o - $amineOrHc)

    if ($isNanoCu) {
        # [n-Hexane, Toluene, H2O, Hydrogen, Argon, n-C12 (Triglyme/Ligand proxy, NBP 216C)]
        if ($sid -eq "S-21") {
            $vec = [double[]]@(0.0, 0.0, 0.005, 0.015, 0.980, 0.0)
        } elseif ($sid -eq "S-22") {
            $vec = [double[]]@(0.15, 0.05, 0.005, 0.25, 0.545, 0.0)
        } elseif ($sid -eq "S-20") {
            $vec = [double[]]@(0.0, 0.0, 1.0, 0.0, 0.0, 0.0)
        } elseif ($sid -eq "S-19") {
            $vec = [double[]]@(0.0, 0.0, 0.55, 0.0, 0.0, 0.45)
        } elseif ($sid -in @("S-10", "S-11", "S-18")) {
            $vec = [double[]]@(0.85, 0.05, $h2o, 0.0, 0.0, [Math]::Max(0.05, $amineOrHc + $co2))
        } elseif ($sid -in @("S-13", "S-14")) {
            $vec = [double[]]@(0.0, [Math]::Max(0.30, $other), $h2o, 0.0, 0.0, [Math]::Max(0.10, $amineOrHc + $co2))
        } else {
            $vec = [double[]]@(0.0, 0.05, $h2o, 0.0, 0.0, [Math]::Max(0.50, $other + $amineOrHc + $co2))
        }
    } elseif ($isSaf) {
        # [Methane, CO2, Hydrogen, CO, H2O, n-C12, n-C16, n-Hexane]
        if ($phase -eq "Hydrogen") {
            $vec = [double[]]@(0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0)
        } elseif ($phase -eq "Hydrocarbon") {
            $vec = [double[]]@(0.0, 0.0, 0.0, 0.0, 0.0, 0.72, 0.16, 0.12)
        } elseif ($phase -eq "Steam" -or $phase -eq "Utility") {
            $vec = [double[]]@(0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0)
        } elseif ($phase -eq "Syngas") {
            $coF = [Math]::Max(0.05, 0.84 - $co2 - $h2o)
            $vec = [double[]]@(0.02, $co2, 0.14, $coF, $h2o, 0.0, 0.0, 0.0)
        } else {
            $vec = [double[]]@($amineOrHc, $co2, 0.0, 0.0, $h2o, 0.0, 0.0, $other)
        }
    } elseif ($isDac) {
        # [CO2, H2O, Nitrogen, Oxygen] — true atmospheric air (76.7% N2 / 23.3% O2 dry basis); pure N2 on purge S-22
        if ($sid -eq "S-22") {
            $vec = [double[]]@(0.0, 0.0, 1.0, 0.0)
        } else {
            $vec = [double[]]@($co2, $h2o, ($other * 0.767), ($other * 0.233))
        }
    } else {
        # [CO2, H2O, MEAmine, Nitrogen, Oxygen]
        $vec = [double[]]@($co2, $h2o, $amineOrHc, ($other * 0.88), ($other * 0.12))
    }
    return ,(Normalize-Fracs $vec)
}

function Set-StreamSpec($ms, $st, [double]$dT = 0.0, [double]$dP = 0.0) {
    $tempC = (Num $st.temp_C 40.0) + $dT
    $presBara = [Math]::Max(0.2, (Num $st.pressure_bara 1.5) + $dP)
    $presKpa = $presBara * 100.0
    $massTph = Num $st.massFlow_tph 0.0
    $massKgs = if ($massTph -gt 0.001) { ($massTph * 1000.0) / 3600.0 } else { 0.001 }
    $vec = Get-MassFracs $st
    try { $ms.Temperature.Value = $tempC } catch { }
    try { $ms.Pressure.Value = $presKpa } catch { }
    try { $ms.MassFlow.Value = $massKgs } catch { }
    try { $ms.ComponentMassFractionValue = $vec } catch { }
}

$hysys = New-Object -ComObject HYSYS.Application
$hysys.Visible = $false
$case = $null

try {
    $case = $hysys.SimulationCases.Add()
    $basis = $case.BasisManager
    $fp = $basis.FluidPackages.Add()

    if ($isNanoCu) {
        $fp.PropertyPackageName = "PRSV"
        $comps = @("n-Hexane", "Toluene", "H2O", "Hydrogen", "Argon", "n-C12")
    } elseif ($isSaf) {
        $fp.PropertyPackageName = "PRSV"
        $comps = @("Methane", "CO2", "Hydrogen", "CO", "H2O", "n-C12", "n-C16", "n-Hexane")
    } elseif ($isDac) {
        $fp.PropertyPackageName = "PRSV"
        $comps = @("CO2", "H2O", "Nitrogen", "Oxygen")
    } else {
        $fp.PropertyPackageName = "NRTL"
        $comps = @("CO2", "H2O", "MEAmine", "Nitrogen", "Oxygen")
    }

    foreach ($c in $comps) {
        $null = $fp.Components.Add($c)
    }
    $basis.EndBasisChange()

    # Pause solver while wiring full flowsheet topology to avoid transient mid-build consistency conflicts
    $case.Solver.CanSolve = $false

    $fs = $case.Flowsheet
    $matStreams = $fs.MaterialStreams
    $enStreams = $fs.EnergyStreams
    $ops = $fs.Operations()

    $streams = if ($payload.active -and $payload.active.streams) { @($payload.active.streams) } else { @() }
    $equipment = if ($payload.active -and $payload.active.equipment) { @($payload.active.equipment) } else { @() }

    # Index equipment & stream connectivity (fromId -> toId)
    $eqById = @{}
    $inByEq = @{}
    $outByEq = @{}
    foreach ($eq in $equipment) {
        $id = Str $eq.id ""
        if ($id -eq "") { continue }
        $eqById[$id] = $eq
        $inByEq[$id] = New-Object System.Collections.ArrayList
        $outByEq[$id] = New-Object System.Collections.ArrayList
    }

    $streamObjById = @{}
    $streamDataById = @{}
    foreach ($st in $streams) {
        $sid = Str $st.id ""
        if ($sid -eq "") { continue }
        $streamDataById[$sid] = $st
        $ms = $matStreams.Add($sid)
        $streamObjById[$sid] = $ms

        $fromId = Str $st.fromId ""
        $toId = Str $st.toId ""
        if ($outByEq.ContainsKey($fromId)) { $null = $outByEq[$fromId].Add($st) }
        if ($inByEq.ContainsKey($toId)) { $null = $inByEq[$toId].Add($st) }
    }

    # Helper to create an auxiliary boundary/intermediate stream
    $auxFeeds = New-Object System.Collections.ArrayList
    function New-AuxStream([string]$name, $refSt, [bool]$isFeed, [double]$dT = 0.0, [double]$dP = 0.0) {
        $ms = $matStreams.Add($name)
        if ($isFeed) {
            Set-StreamSpec $ms $refSt $dT $dP
            $null = $auxFeeds.Add($ms)
        }
        return $ms
    }

    $eqCount = 0
    $connCount = 0

    foreach ($eq in $equipment) {
        $id = Str $eq.id ""
        if ($id -eq "") { continue }
        $kind = (Str $eq.kind "vessel").ToLowerInvariant()
        if ($kind -eq "substation") { continue }
        $tag = Str $eq.tag $id

        $ins = @($inByEq[$id])
        $outs = @($outByEq[$id])

        # --- CASE A: 2-Sided Heat Exchangers ---
        $isTwoSidedHX = ($kind -eq "exchanger") -or ($kind -eq "reboiler" -and ($ins.Count -ge 2 -or $outs.Count -ge 2))
        if ($isTwoSidedHX) {
            $hx = $ops.Add($tag, "heatexop")
            $eqCount++

            $hotIn = $null; $hotOut = $null; $coldIn = $null; $coldOut = $null
            if ($ins.Count -eq 2 -and $outs.Count -eq 2) {
                # E.g. E-101 Rich/Lean Cross HX
                $coldIn = $streamObjById[(Str $ins[0].id "")]
                $hotIn = $streamObjById[(Str $ins[1].id "")]
                $coldOut = $streamObjById[(Str $outs[0].id "")]
                $hotOut = $streamObjById[(Str $outs[1].id "")]
            } elseif ($ins.Count -eq 1 -and $outs.Count -eq 2) {
                # E.g. E-103 Overhead Condenser / E-201 WHB
                $hotIn = $streamObjById[(Str $ins[0].id "")]
                $hotOut = $streamObjById[(Str $outs[0].id "")]
                $coldOut = $streamObjById[(Str $outs[1].id "")]
                $coldIn = New-AuxStream ("CW-IN-" + $tag) $outs[1] $true -15.0 0.3
            } elseif ($ins.Count -eq 2 -and $outs.Count -eq 1) {
                # E.g. E-104 Lean Cooler / E-301 FT Condenser
                $hotIn = $streamObjById[(Str $ins[0].id "")]
                $hotOut = $streamObjById[(Str $outs[0].id "")]
                $coldIn = $streamObjById[(Str $ins[1].id "")]
                $coldOut = New-AuxStream ("CW-OUT-" + $tag) $ins[1] $false 10.0 -0.3
            } elseif ($ins.Count -ge 3 -and $outs.Count -eq 1) {
                # E.g. E-102 Reboiler (S-06 Boilup + S-13 LP Steam + S-15 HP Steam -> S-14 Condensate)
                $coldIn = $streamObjById[(Str $ins[0].id "")]
                $coldOut = New-AuxStream ("BOILUP-" + $tag) $ins[0] $false 4.0 -0.05
                $hotOut = $streamObjById[(Str $outs[0].id "")]

                $mix = $ops.Add("MIX-" + $tag, "mixerop")
                for ($k = 1; $k -lt $ins.Count; $k++) {
                    $null = $mix.Feeds.Add($streamObjById[(Str $ins[$k].id "")])
                    $connCount++
                }
                $hotIn = New-AuxStream ("STM-" + $tag) $ins[1] $false 0.0 0.0
                $mix.Product = $hotIn
                $connCount++
            } else {
                $hotIn = if ($ins.Count -gt 0) { $streamObjById[(Str $ins[0].id "")] } else { New-AuxStream ("HIN-" + $tag) $null $true }
                $hotOut = if ($outs.Count -gt 0) { $streamObjById[(Str $outs[0].id "")] } else { New-AuxStream ("HOUT-" + $tag) $null $false }
                $coldIn = New-AuxStream ("CIN-" + $tag) $null $true
                $coldOut = New-AuxStream ("COUT-" + $tag) $null $false
            }

            $hx.ShellSideFeed = $hotIn
            $hx.ShellSideProduct = $hotOut
            $hx.TubeSideFeed = $coldIn
            $hx.TubeSideProduct = $coldOut
            $connCount += 4
            try { $hx.ShellSidePressureDropValue = 20.0 } catch { }
            try { $hx.TubeSidePressureDropValue = 20.0 } catch { }
            continue
        }

        # --- CASE B: Single-Path Unit Operations ---
        $isSinglePath = ($kind -in @("pump","blower","compressor","turbine","reboiler","boiler","heatpump","chiller","coolingtower","psv","tank"))
        if ($isSinglePath -and $kind -ne "tank") {
            $moniker = switch ($kind) {
                "pump"         { "pumpop" }
                "blower"       { "compressor" }
                "compressor"   { "compressor" }
                "turbine"      { "expandop" }
                "reboiler"     { "heaterop" }
                "boiler"       { "heaterop" }
                "heatpump"     { "heaterop" }
                "chiller"      { "coolerop" }
                "coolingtower" { "coolerop" }
                "psv"          { "valveop" }
                default        { "heaterop" }
            }
            $uo = $ops.Add($tag, $moniker)
            $eqCount++

            # Wire Inlet
            if ($ins.Count -eq 0) {
                $dP = if ($kind -in @("pump","blower","compressor")) { -0.2 } else { 0.0 }
                $dT = if ($kind -in @("boiler","heatpump")) { -40.0 } else { 0.0 }
                $refOut = if ($outs.Count -gt 0) { $outs[0] } else { $null }
                $feedMs = New-AuxStream ("FEED-" + $tag) $refOut $true $dT $dP
            } elseif ($ins.Count -eq 1) {
                $feedMs = $streamObjById[(Str $ins[0].id "")]
            } else {
                $mix = $ops.Add("MIX-" + $tag, "mixerop")
                foreach ($sIn in $ins) {
                    $null = $mix.Feeds.Add($streamObjById[(Str $sIn.id "")])
                    $connCount++
                }
                $feedMs = New-AuxStream ("M-" + $tag) $ins[0] $false
                $mix.Product = $feedMs
                $connCount++
            }
            $uo.FeedStream = $feedMs
            $connCount++

            # Wire Outlet
            if ($outs.Count -eq 0) {
                $dT = if ($kind -in @("coolingtower","chiller")) { -10.0 } else { 0.0 }
                $dP = if ($kind -eq "psv") { -1.0 } else { 0.0 }
                $refIn = if ($ins.Count -gt 0) { $ins[0] } else { $null }
                $prodMs = New-AuxStream ("OUT-" + $tag) $refIn $false $dT $dP
                $uo.ProductStream = $prodMs
                $connCount++
            } elseif ($outs.Count -eq 1) {
                $prodMs = $streamObjById[(Str $outs[0].id "")]
                $uo.ProductStream = $prodMs
                $connCount++
            } else {
                $prodMs = New-AuxStream ("P-" + $tag) $outs[0] $false
                $uo.ProductStream = $prodMs
                $connCount++
                $tee = $ops.Add("TEE-" + $tag, "teeop")
                $tee.FeedStream = $prodMs
                $connCount++
                foreach ($sOut in $outs) {
                    $null = $tee.Products.Add($streamObjById[(Str $sOut.id "")])
                    $connCount++
                }
            }

            # Wire Energy Stream for Pump, Compressor, Blower, Expander, Heater, Cooler
            if ($moniker -ne "valveop") {
                $prefix = if ($moniker -in @("pumpop","compressor","expandop")) { "W-" } else { "Q-" }
                $es = $enStreams.Add($prefix + $tag)
                $uo.EnergyStream = $es
                $connCount++
            }
            continue
        }

        # --- CASE C: Separators / Vessels / Columns / Reactors / Dryers / Electrolyzers / Tanks ---
        $sepMoniker = if ($kind -eq "tank") { "tankop" } else { "flashtank" }
        $sep = $ops.Add($tag, $sepMoniker)
        $eqCount++

        # Wire Inlets (flashtank / tankop supports unlimited Feeds.Add)
        if ($ins.Count -eq 0) {
            $refOut = if ($outs.Count -gt 0) { $outs[0] } else { $null }
            $feedMs = New-AuxStream ("FEED-" + $tag) $refOut $true 0.0 0.2
            $null = $sep.Feeds.Add($feedMs)
            $connCount++
        } else {
            foreach ($sIn in $ins) {
                $null = $sep.Feeds.Add($streamObjById[(Str $sIn.id "")])
                $connCount++
            }
        }

        # Partition outlets into Vapor-like vs Liquid-like
        $vapOuts = New-Object System.Collections.ArrayList
        $liqOuts = New-Object System.Collections.ArrayList
        foreach ($o in $outs) {
            if (Is-VaporLike (Str $o.phase "Gas")) {
                $null = $vapOuts.Add($o)
            } else {
                $null = $liqOuts.Add($o)
            }
        }

        # Wire VaporProduct
        if ($vapOuts.Count -eq 0) {
            $refSt = if ($ins.Count -gt 0) { $ins[0] } elseif ($outs.Count -gt 0) { $outs[0] } else { $null }
            $vMs = New-AuxStream ("VAP-" + $tag) $refSt $false
            $sep.VapourProduct = $vMs
            $connCount++
        } elseif ($vapOuts.Count -eq 1) {
            $sep.VapourProduct = $streamObjById[(Str $vapOuts[0].id "")]
            $connCount++
        } else {
            $vMid = New-AuxStream ("OVHD-" + $tag) $vapOuts[0] $false
            $sep.VapourProduct = $vMid
            $connCount++
            $teeV = $ops.Add("TEE-" + $tag + "-V", "teeop")
            $teeV.FeedStream = $vMid
            $connCount++
            foreach ($vo in $vapOuts) {
                $null = $teeV.Products.Add($streamObjById[(Str $vo.id "")])
                $connCount++
            }
        }

        # Wire LiquidProduct
        if ($liqOuts.Count -eq 0) {
            $refSt = if ($ins.Count -gt 0) { $ins[0] } elseif ($outs.Count -gt 0) { $outs[0] } else { $null }
            $lMs = New-AuxStream ("LIQ-" + $tag) $refSt $false
            $sep.LiquidProduct = $lMs
            $connCount++
        } elseif ($liqOuts.Count -eq 1) {
            $sep.LiquidProduct = $streamObjById[(Str $liqOuts[0].id "")]
            $connCount++
        } else {
            $lMid = New-AuxStream ("BTM-" + $tag) $liqOuts[0] $false
            $sep.LiquidProduct = $lMid
            $connCount++
            $teeL = $ops.Add("TEE-" + $tag + "-L", "teeop")
            $teeL.FeedStream = $lMid
            $connCount++
            foreach ($lo in $liqOuts) {
                $null = $teeL.Products.Add($streamObjById[(Str $lo.id "")])
                $connCount++
            }
        }
    }

    # Populate SuperChE T/P/MassFlow/Composition on all primary SuperChE streams so the HMB values are preserved on every stream
    foreach ($st in $streams) {
        $sid = Str $st.id ""
        if ($streamObjById.ContainsKey($sid)) {
            Set-StreamSpec $streamObjById[$sid] $st 0.0 0.0
        }
    }

    # Attach SuperChE Equipment & Stream HMB Summary Spreadsheets inside the HYSYS flowsheet
    try {
        $ss = $ops.Add("SuperChE_Equipment_HMB", "spreadsheetop")
        $ss.Cell("A1").CellText = "Plant: $plantCode ($caseId)"
        $ss.Cell("B1").CellText = "Equipment Name"
        $ss.Cell("C1").CellText = "Sub-Package"
        $ss.Cell("D1").CellText = "Duty (MW)"
        $ss.Cell("E1").CellText = "Power (kW)"
        $ss.Cell("F1").CellText = "Design P (bara)"
        $ss.Cell("G1").CellText = "Design T (C)"

        $row = 2
        foreach ($eq in $equipment) {
            if ($row -gt 45) { break }
            $ss.Cell("A$row").CellText = Str $eq.tag (Str $eq.id "EQ")
            $ss.Cell("B$row").CellText = Str $eq.name ""
            $ss.Cell("C$row").CellText = Str $eq.subPackage ""
            $ss.Cell("D$row").CellValue = Num $eq.duty_MW 0.0
            $ss.Cell("E$row").CellValue = Num $eq.power_kW 0.0
            $ss.Cell("F$row").CellValue = Num $eq.designPressure_bara 0.0
            $ss.Cell("G$row").CellValue = Num $eq.designTemp_C 0.0
            $row++
        }
    } catch { }

    try {
        $ss2 = $ops.Add("SuperChE_Stream_HMB", "spreadsheetop")
        $ss2.Cell("A1").CellText = "Stream ID"
        $ss2.Cell("B1").CellText = "From -> To"
        $ss2.Cell("C1").CellText = "Service"
        $ss2.Cell("D1").CellText = "Mass (t/h)"
        $ss2.Cell("E1").CellText = "Temp (C)"
        $ss2.Cell("F1").CellText = "Press (bara)"
        $row = 2
        foreach ($st in $streams) {
            if ($row -gt 45) { break }
            $ss2.Cell("A$row").CellText = Str $st.id ""
            $ss2.Cell("B$row").CellText = "$(Str $st.fromId '') -> $(Str $st.toId '')"
            $ss2.Cell("C$row").CellText = Str $st.name ""
            $ss2.Cell("D$row").CellValue = Num $st.massFlow_tph 0.0
            $ss2.Cell("E$row").CellValue = Num $st.temp_C 0.0
            $ss2.Cell("F$row").CellValue = Num $st.pressure_bara 0.0
            $row++
        }
    } catch { }

    $case.SaveAs($absOut)
    $size = (Get-Item $absOut).Length
    Write-Output "HYSYS_OK|FluidPkg=$($fp.PropertyPackageName)|Compounds=$($comps.Length)|Equipment=$eqCount|PrimaryStreams=$($streams.Count)|TotalStreams=$($matStreams.Count)|EnergyStreams=$($enStreams.Count)|Connections=$connCount|Bytes=$size|File=$absOut"
} finally {
    if ($null -ne $case) {
        try { $case.Close($false) } catch { }
    }
    try { $hysys.Quit() } catch { }
}
