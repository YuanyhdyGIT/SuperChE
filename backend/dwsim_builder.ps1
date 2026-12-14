param(
    [Parameter(Mandatory=$true)][string]$JsonPath,
    [Parameter(Mandatory=$true)][string]$OutPath
)

$ErrorActionPreference = "Stop"

# Locate local DWSIM installation containing DWSIM.Automation.dll
$candidates = @(
    "$env:LOCALAPPDATA\DWSIM",
    "$env:LOCALAPPDATA\Programs\DWSIM",
    "C:\Program Files\DWSIM",
    "C:\Program Files (x86)\DWSIM"
)
$dwsimDir = $null
foreach ($c in $candidates) {
    if (Test-Path (Join-Path $c "DWSIM.Automation.dll")) {
        $dwsimDir = $c
        break
    }
}
if (-not $dwsimDir) {
    throw "Local DWSIM installation with DWSIM.Automation.dll not found."
}

$absJson = [System.IO.Path]::GetFullPath($JsonPath)
$absOut = [System.IO.Path]::GetFullPath($OutPath)
$outParent = [System.IO.Path]::GetDirectoryName($absOut)
if (-not (Test-Path $outParent)) {
    New-Item -ItemType Directory -Force -Path $outParent | Out-Null
}

[System.IO.Directory]::SetCurrentDirectory($dwsimDir)
foreach ($dll in @(
    "CapeOpen.dll",
    "DWSIM.Interfaces.dll",
    "DWSIM.SharedClasses.dll",
    "DWSIM.Thermodynamics.dll",
    "DWSIM.UnitOperations.dll",
    "DWSIM.FlowsheetBase.dll",
    "DWSIM.Automation.dll"
)) {
    $null = [System.Reflection.Assembly]::LoadFrom((Join-Path $dwsimDir $dll))
}

$refs = @(
    (Join-Path $dwsimDir "CapeOpen.dll"),
    (Join-Path $dwsimDir "DWSIM.Interfaces.dll"),
    (Join-Path $dwsimDir "DWSIM.SharedClasses.dll"),
    (Join-Path $dwsimDir "DWSIM.Thermodynamics.dll"),
    (Join-Path $dwsimDir "DWSIM.UnitOperations.dll"),
    (Join-Path $dwsimDir "DWSIM.FlowsheetBase.dll"),
    (Join-Path $dwsimDir "DWSIM.Automation.dll"),
    "System.Web.Extensions.dll",
    "System.Xml.Linq.dll"
)

$csharp = @'
using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Reflection;
using System.Web.Script.Serialization;
using DWSIM.Automation;
using DWSIM.Interfaces;
using DWSIM.Interfaces.Enums.GraphicObjects;
using DWSIM.Thermodynamics.PropertyPackages;
using DWSIM.Thermodynamics.Streams;

public static class SuperChEDwsimBuilder
{
    private static double ToDouble(Dictionary<string, object> d, string key, double defVal)
    {
        if (d == null || !d.ContainsKey(key) || d[key] == null) return defVal;
        try { return Convert.ToDouble(d[key], CultureInfo.InvariantCulture); }
        catch { return defVal; }
    }

    private static string ToStr(Dictionary<string, object> d, string key, string defVal)
    {
        if (d == null || !d.ContainsKey(key) || d[key] == null) return defVal;
        return Convert.ToString(d[key], CultureInfo.InvariantCulture);
    }

    private static double[] Normalize(double[] arr)
    {
        double sum = 0.0;
        for (int i = 0; i < arr.Length; i++)
        {
            if (arr[i] < 0.0 || double.IsNaN(arr[i]) || double.IsInfinity(arr[i])) arr[i] = 0.0;
            sum += arr[i];
        }
        if (sum <= 1e-9)
        {
            arr[0] = 1.0;
            return arr;
        }
        for (int i = 0; i < arr.Length; i++) arr[i] = arr[i] / sum;
        return arr;
    }

    private static bool IsVaporLike(string phase)
    {
        string p = (phase ?? "").ToLowerInvariant();
        return p.Contains("gas") || p.Contains("steam") || p.Contains("hydrogen")
            || p.Contains("syngas") || p.Contains("vapor") || p.Contains("dense")
            || p.Contains("supercritical");
    }

    private static double[] ComputeMassFracs(Dictionary<string, object> st, bool isSaf, bool isDac, bool isNanoCu, out bool useLiquidPP)
    {
        useLiquidPP = false;
        string phase = ToStr(st, "phase", "Gas");
        string sid = ToStr(st, "id", "");
        double tempC = ToDouble(st, "temp_C", 40.0);
        double co2 = Math.Max(0.0, ToDouble(st, "co2_wtPct", 0.0) / 100.0);
        double h2o = Math.Max(0.0, ToDouble(st, "h2o_wtPct", 0.0) / 100.0);
        double amineOrHc = Math.Max(0.0, ToDouble(st, "amine_wtPct", 0.0) / 100.0);
        double other = Math.Max(0.0, 1.0 - co2 - h2o - amineOrHc);

        double[] mf;
        if (isNanoCu)
        {
            // [n-Hexane, Toluene, Water, Hydrogen, Argon, n-Dodecane (Triglyme/Ligand proxy, NBP 216C)]
            if (string.Equals(sid, "S-21", StringComparison.OrdinalIgnoreCase))
                mf = new[] { 0.0, 0.0, 0.005, 0.015, 0.980, 0.0 };
            else if (string.Equals(sid, "S-22", StringComparison.OrdinalIgnoreCase))
                mf = new[] { 0.15, 0.05, 0.005, 0.25, 0.545, 0.0 };
            else if (string.Equals(sid, "S-20", StringComparison.OrdinalIgnoreCase))
                mf = new[] { 0.0, 0.0, 1.0, 0.0, 0.0, 0.0 };
            else if (string.Equals(sid, "S-19", StringComparison.OrdinalIgnoreCase))
                mf = new[] { 0.0, 0.0, 0.55, 0.0, 0.0, 0.45 };
            else if (string.Equals(sid, "S-10", StringComparison.OrdinalIgnoreCase) || string.Equals(sid, "S-11", StringComparison.OrdinalIgnoreCase) || string.Equals(sid, "S-18", StringComparison.OrdinalIgnoreCase))
                mf = new[] { 0.85, 0.05, h2o, 0.0, 0.0, Math.Max(0.05, amineOrHc + co2) };
            else if (string.Equals(sid, "S-13", StringComparison.OrdinalIgnoreCase) || string.Equals(sid, "S-14", StringComparison.OrdinalIgnoreCase))
                mf = new[] { 0.0, Math.Max(0.30, other), h2o, 0.0, 0.0, Math.Max(0.10, amineOrHc + co2) };
            else
                mf = new[] { 0.0, 0.05, h2o, 0.0, 0.0, Math.Max(0.50, other + amineOrHc + co2) };
        }
        else if (isSaf)
        {
            if (string.Equals(phase, "Hydrogen", StringComparison.OrdinalIgnoreCase))
                mf = new[] { 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0 };
            else if (string.Equals(phase, "Hydrocarbon", StringComparison.OrdinalIgnoreCase))
                mf = new[] { 0.0, 0.0, 0.0, 0.0, 0.0, 0.72, 0.16, 0.12 };
            else if (string.Equals(phase, "Steam", StringComparison.OrdinalIgnoreCase) || string.Equals(phase, "Utility", StringComparison.OrdinalIgnoreCase))
                mf = new[] { 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0 };
            else if (string.Equals(phase, "Syngas", StringComparison.OrdinalIgnoreCase))
                mf = new[] { 0.02, co2, 0.14, Math.Max(0.05, 0.84 - co2 - h2o), h2o, 0.0, 0.0, 0.0 };
            else
                mf = new[] { Math.Max(0.0, amineOrHc), co2, 0.0, 0.0, h2o, 0.0, 0.0, other };
        }
        else if (isDac)
        {
            // [Carbon dioxide, Water, Nitrogen, Oxygen] — true atmospheric air (76.7% N2 / 23.3% O2 dry); pure N2 on S-22
            if (string.Equals(sid, "S-22", StringComparison.OrdinalIgnoreCase))
                mf = new[] { 0.0, 0.0, 1.0, 0.0 };
            else
                mf = new[] { co2, h2o, other * 0.767, other * 0.233 };
        }
        else
        {
            mf = new[] { co2, h2o, amineOrHc, other * 0.88, other * 0.12 };
            if (amineOrHc > 0.05 || (h2o > 0.85 && tempC < 150.0))
                useLiquidPP = true;
        }
        return Normalize(mf);
    }

    private static MaterialStream CreateFlashedStream(
        IFlowsheet sim, IPropertyPackage ppPR, IPropertyPackage ppLiquid,
        string tag, int x, int y, double tempC, double presBara, double massKgs,
        double[] massFracs, bool useLiquidPP, ref int flashedCount)
    {
        var ms = (MaterialStream)sim.AddObject(ObjectType.MaterialStream, x, y, tag);
        ms.PropertyPackage = (PropertyPackage)(useLiquidPP ? ppLiquid : ppPR);
        ms.SetTemperature(tempC + 273.15);
        ms.SetPressure(Math.Max(0.2, presBara) * 100000.0);
        ms.SetMassFlow(Math.Max(0.001, massKgs));
        ms.SetOverallMassComposition(Normalize(massFracs));
        try
        {
            ms.Calculate();
            flashedCount++;
        }
        catch
        {
            try
            {
                ms.PropertyPackage = (PropertyPackage)ppPR;
                ms.Calculate();
                flashedCount++;
            }
            catch { }
        }
        return ms;
    }

    private static bool TryConnect(IFlowsheet sim, IGraphicObject fromObj, IGraphicObject toObj, int fromIdx, int toIdx, ref int connCount)
    {
        try
        {
            sim.ConnectObjects(fromObj, toObj, fromIdx, toIdx);
            connCount++;
            return true;
        }
        catch
        {
            return false;
        }
    }

    private static void AttachEnergyStream(IFlowsheet sim, ISimulationObject uo, ObjectType otype, string tag, int x, int y, ref int connCount)
    {
        bool needsEnergyIn = (otype == ObjectType.Pump || otype == ObjectType.Compressor || otype == ObjectType.Heater);
        bool needsEnergyOut = (otype == ObjectType.Cooler || otype == ObjectType.Expander);
        if (!needsEnergyIn && !needsEnergyOut) return;

        string prefix = (otype == ObjectType.Pump || otype == ObjectType.Compressor || otype == ObjectType.Expander) ? "W-" : "Q-";
        ISimulationObject es = sim.AddObject(ObjectType.EnergyStream, x, y + 70, prefix + tag);
        if (needsEnergyIn)
        {
            TryConnect(sim, es.GraphicObject, uo.GraphicObject, 0, 1, ref connCount);
        }
        else
        {
            // Cooler/Expander energy stream port
            if (!TryConnect(sim, uo.GraphicObject, es.GraphicObject, 0, 0, ref connCount))
            {
                TryConnect(sim, es.GraphicObject, uo.GraphicObject, 0, 1, ref connCount);
            }
        }
    }

    public static string Build(string dwsimDir, string jsonPath, string outPath)
    {
        AppDomain.CurrentDomain.AssemblyResolve += (s, e) =>
        {
            string dllName = new AssemblyName(e.Name).Name + ".dll";
            string full = Path.Combine(dwsimDir, dllName);
            return File.Exists(full) ? Assembly.LoadFrom(full) : null;
        };

        var serializer = new JavaScriptSerializer { MaxJsonLength = 64 * 1024 * 1024 };
        var payload = serializer.Deserialize<Dictionary<string, object>>(File.ReadAllText(jsonPath));

        string plantId = ToStr(payload, "plantId", "AMINE_CO2CCS");
        string plantCode = ToStr(payload, "plantCode", "Amine-CO2CCS");
        string caseId = ToStr(payload, "activeCaseId", "NOMINAL");
        bool isSaf = string.Equals(plantId, "BIOGAS_SAF", StringComparison.OrdinalIgnoreCase);
        bool isDac = string.Equals(plantId, "DAC_TSA", StringComparison.OrdinalIgnoreCase);
        bool isNanoCu = string.Equals(plantId, "NANO_CU", StringComparison.OrdinalIgnoreCase);

        var active = payload.ContainsKey("active") ? payload["active"] as Dictionary<string, object> : new Dictionary<string, object>();
        var eqEnum = (active != null && active.ContainsKey("equipment")) ? active["equipment"] as IEnumerable : null;
        var stEnum = (active != null && active.ContainsKey("streams")) ? active["streams"] as IEnumerable : null;

        var eqList = new List<Dictionary<string, object>>();
        var eqById = new Dictionary<string, Dictionary<string, object>>();
        if (eqEnum != null)
        {
            foreach (var item in eqEnum)
            {
                var d = item as Dictionary<string, object>;
                if (d == null) continue;
                string id = ToStr(d, "id", "");
                if (id == "") continue;
                eqList.Add(d);
                eqById[id] = d;
            }
        }

        var stList = new List<Dictionary<string, object>>();
        var inStreamsByEq = new Dictionary<string, List<Dictionary<string, object>>>();
        var outStreamsByEq = new Dictionary<string, List<Dictionary<string, object>>>();
        foreach (var eq in eqList)
        {
            string id = ToStr(eq, "id", "");
            inStreamsByEq[id] = new List<Dictionary<string, object>>();
            outStreamsByEq[id] = new List<Dictionary<string, object>>();
        }

        if (stEnum != null)
        {
            foreach (var item in stEnum)
            {
                var st = item as Dictionary<string, object>;
                if (st == null) continue;
                stList.Add(st);
                string fromId = ToStr(st, "fromId", "");
                string toId = ToStr(st, "toId", "");
                if (outStreamsByEq.ContainsKey(fromId)) outStreamsByEq[fromId].Add(st);
                if (inStreamsByEq.ContainsKey(toId)) inStreamsByEq[toId].Add(st);
            }
        }

        var interf = new Automation3();
        IFlowsheet sim = interf.CreateFlowsheet();

        string[] compounds = isNanoCu
            ? new[] { "n-Hexane", "Toluene", "Water", "Hydrogen", "Argon", "n-Dodecane" }
            : isSaf
            ? new[] { "Methane", "Carbon dioxide", "Hydrogen", "Carbon monoxide", "Water", "n-Dodecane", "N-hexadecane", "n-Hexane" }
            : isDac
            ? new[] { "Carbon dioxide", "Water", "Nitrogen", "Oxygen" }
            : new[] { "Carbon dioxide", "Water", "Monoethanolamine", "Nitrogen", "Oxygen" };

        foreach (string c in compounds) sim.AddCompound(c);

        IPropertyPackage ppPR = sim.CreateAndAddPropertyPackage("Peng-Robinson (PR)");
        IPropertyPackage ppLiquid = (isSaf || isDac || isNanoCu) ? ppPR : sim.CreateAndAddPropertyPackage("NRTL");
        double[] defaultWaterMF = isNanoCu
            ? new[] { 0.0, 0.0, 1.0, 0.0, 0.0, 0.0 }
            : isSaf
            ? new[] { 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0 }
            : isDac
            ? new[] { 0.0, 1.0, 0.0, 0.0 }
            : new[] { 0.0, 1.0, 0.0, 0.0, 0.0 };

        try
        {
            sim.FlowsheetOptions.SimulationName = "SuperChE_" + plantCode + "_" + caseId;
            sim.FlowsheetOptions.SimulationAuthor = "SuperChE Digital Plant Platform";
            sim.FlowsheetOptions.SimulationComments = string.Format(
                CultureInfo.InvariantCulture,
                "Fully connected DWSIM v9.0.5 flowsheet generated natively via DWSIM.Automation3 from SuperChE SSOT ({0}, Case: {1}).",
                plantCode, caseId
            );
        }
        catch { }

        // 1. Place all equipment coordinates (generous 2.2x PFD spacing for clean routing)
        var eqCoords = new Dictionary<string, int[]>();
        for (int idx = 0; idx < eqList.Count; idx++)
        {
            var eq = eqList[idx];
            string id = ToStr(eq, "id", "EQ-" + idx);
            var pfd = eq.ContainsKey("pfdPos") ? eq["pfdPos"] as Dictionary<string, object> : null;
            int x = (int)Math.Round(ToDouble(pfd, "x", 120 + (idx % 6) * 180) * 2.2);
            int y = (int)Math.Round(ToDouble(pfd, "y", 120 + (idx / 6) * 180) * 2.2);
            eqCoords[id] = new[] { x, y };
        }

        // 2. Create & flash all SuperChE Material Streams at midpoints between fromId and toId
        var streamObjById = new Dictionary<string, MaterialStream>();
        int flashedCount = 0;
        for (int sIdx = 0; sIdx < stList.Count; sIdx++)
        {
            var st = stList[sIdx];
            string sid = ToStr(st, "id", "S-" + sIdx);
            string fromId = ToStr(st, "fromId", "");
            string toId = ToStr(st, "toId", "");

            int sx = 120 + (sIdx % 8) * 180;
            int sy = 750 + (sIdx / 8) * 120;
            if (eqCoords.ContainsKey(fromId) && eqCoords.ContainsKey(toId))
            {
                sx = (eqCoords[fromId][0] + eqCoords[toId][0]) / 2;
                sy = (eqCoords[fromId][1] + eqCoords[toId][1]) / 2;
            }
            else if (eqCoords.ContainsKey(fromId))
            {
                sx = eqCoords[fromId][0] + 100;
                sy = eqCoords[fromId][1];
            }

            double tempC = ToDouble(st, "temp_C", 40.0);
            double presBara = Math.Max(0.2, ToDouble(st, "pressure_bara", 1.5));
            double massTph = ToDouble(st, "massFlow_tph", 0.0);
            double massKgs = massTph > 0.001 ? (massTph * 1000.0 / 3600.0) : 0.001;
            bool useLiq;
            double[] mf = ComputeMassFracs(st, isSaf, isDac, isNanoCu, out useLiq);

            streamObjById[sid] = CreateFlashedStream(sim, ppPR, ppLiquid, sid, sx, sy, tempC, presBara, massKgs, mf, useLiq, ref flashedCount);
        }

        // Helper to clone a boundary/intermediate stream from a reference SuperChE stream
        Func<string, int, int, Dictionary<string, object>, double, double, MaterialStream> makeAuxStream =
            (tag, x, y, refSt, dT, dP) =>
            {
                double tC = refSt != null ? ToDouble(refSt, "temp_C", 40.0) + dT : 35.0;
                double pB = Math.Max(0.5, (refSt != null ? ToDouble(refSt, "pressure_bara", 1.5) : 2.0) + dP);
                double mTph = refSt != null ? ToDouble(refSt, "massFlow_tph", 10.0) : 10.0;
                double mKgs = mTph > 0.001 ? (mTph * 1000.0 / 3600.0) : 0.5;
                bool useLiq = !isSaf && !isNanoCu;
                double[] mf = refSt != null ? ComputeMassFracs(refSt, isSaf, isDac, isNanoCu, out useLiq) : defaultWaterMF;
                return CreateFlashedStream(sim, ppPR, ppLiquid, tag, x, y, tC, pB, mKgs, mf, useLiq, ref flashedCount);
            };

        // 3. Create every Unit Operation & wire EVERY inlet/outlet/energy stream!
        int eqCount = 0;
        int connCount = 0;

        foreach (var eq in eqList)
        {
            string id = ToStr(eq, "id", "");
            string tag = ToStr(eq, "tag", id);
            string kind = ToStr(eq, "kind", "vessel").ToLowerInvariant();
            if (kind == "substation") continue;

            int x = eqCoords[id][0];
            int y = eqCoords[id][1];
            var ins = inStreamsByEq[id];
            var outs = outStreamsByEq[id];

            // --- CASE A: 2-Sided Heat Exchangers (exchanger, or multi-port reboiler like E-102 / E-201) ---
            bool isTwoSidedHX = (kind == "exchanger") || (kind == "reboiler" && (ins.Count >= 2 || outs.Count >= 2));
            if (isTwoSidedHX)
            {
                ISimulationObject hx = sim.AddObject(ObjectType.HeatExchanger, x, y, tag);
                hx.PropertyPackage = ppPR;
                eqCount++;

                MaterialStream hotIn = null, hotOut = null, coldIn = null, coldOut = null;

                if (ins.Count == 2 && outs.Count == 2)
                {
                    // E.g. E-101 Rich/Lean Cross HX: IN[S-04, S-10] -> OUT[S-05, S-11]
                    coldIn = streamObjById[ToStr(ins[0], "id", "")];
                    hotIn = streamObjById[ToStr(ins[1], "id", "")];
                    coldOut = streamObjById[ToStr(outs[0], "id", "")];
                    hotOut = streamObjById[ToStr(outs[1], "id", "")];
                }
                else if (ins.Count == 1 && outs.Count == 2)
                {
                    // E.g. E-103 (IN:S-07 -> OUT:S-08, S-16) or E-201 (IN:S-05 -> OUT:S-06, S-16)
                    hotIn = streamObjById[ToStr(ins[0], "id", "")];
                    hotOut = streamObjById[ToStr(outs[0], "id", "")];
                    coldOut = streamObjById[ToStr(outs[1], "id", "")];
                    coldIn = makeAuxStream("CW-IN-" + tag, x - 90, y + 60, outs[1], -15.0, 0.3);
                }
                else if (ins.Count == 2 && outs.Count == 1)
                {
                    // E.g. E-104 (IN:S-11, S-17 -> OUT:S-12) or E-301 (IN:S-10, S-19 -> OUT:S-11)
                    hotIn = streamObjById[ToStr(ins[0], "id", "")];
                    hotOut = streamObjById[ToStr(outs[0], "id", "")];
                    coldIn = streamObjById[ToStr(ins[1], "id", "")];
                    coldOut = makeAuxStream("CW-OUT-" + tag, x + 90, y + 60, ins[1], 10.0, -0.3);
                }
                else if (ins.Count >= 3 && outs.Count == 1)
                {
                    // E.g. E-102 Reboiler (IN: S-06 Boilup, S-13 LP Steam, S-15 HP Steam -> OUT: S-14 Condensate)
                    coldIn = streamObjById[ToStr(ins[0], "id", "")];
                    coldOut = makeAuxStream("BOILUP-" + tag, x - 90, y - 65, ins[0], 4.0, -0.05);
                    hotOut = streamObjById[ToStr(outs[0], "id", "")];

                    ISimulationObject mix = sim.AddObject(ObjectType.NodeIn, x + 95, y - 65, "MIX-" + tag);
                    mix.PropertyPackage = ppPR;
                    for (int k = 1; k < ins.Count && k <= 6; k++)
                    {
                        var stIn = streamObjById[ToStr(ins[k], "id", "")];
                        TryConnect(sim, stIn.GraphicObject, mix.GraphicObject, 0, k - 1, ref connCount);
                    }
                    hotIn = makeAuxStream("STM-" + tag, x + 50, y - 35, ins[1], 0.0, 0.0);
                    TryConnect(sim, mix.GraphicObject, hotIn.GraphicObject, 0, 0, ref connCount);
                }
                else
                {
                    hotIn = ins.Count > 0 ? streamObjById[ToStr(ins[0], "id", "")] : makeAuxStream("HIN-" + tag, x - 90, y - 40, null, 0, 0);
                    hotOut = outs.Count > 0 ? streamObjById[ToStr(outs[0], "id", "")] : makeAuxStream("HOUT-" + tag, x + 90, y - 40, null, 0, 0);
                    coldIn = makeAuxStream("CIN-" + tag, x - 90, y + 40, null, 0, 0);
                    coldOut = makeAuxStream("COUT-" + tag, x + 90, y + 40, null, 0, 0);
                }

                TryConnect(sim, hotIn.GraphicObject, hx.GraphicObject, 0, 0, ref connCount);
                TryConnect(sim, coldIn.GraphicObject, hx.GraphicObject, 0, 1, ref connCount);
                TryConnect(sim, hx.GraphicObject, hotOut.GraphicObject, 0, 0, ref connCount);
                TryConnect(sim, hx.GraphicObject, coldOut.GraphicObject, 1, 0, ref connCount);
                continue;
            }

            // --- CASE B: Single-Inlet / Single-Outlet Equipment (Pump, Compressor, Blower, Turbine, Heater/Boiler/HeatPump, Cooler/CT, Valve/PSV, Tank) ---
            bool isSinglePath = (kind == "pump" || kind == "blower" || kind == "compressor" || kind == "turbine"
                || kind == "reboiler" || kind == "boiler" || kind == "heatpump" || kind == "chiller"
                || kind == "coolingtower" || kind == "psv" || kind == "tank");

            if (isSinglePath)
            {
                ObjectType otype;
                if (kind == "pump") otype = ObjectType.Pump;
                else if (kind == "blower" || kind == "compressor") otype = ObjectType.Compressor;
                else if (kind == "turbine") otype = ObjectType.Expander;
                else if (kind == "reboiler" || kind == "boiler" || kind == "heatpump") otype = ObjectType.Heater;
                else if (kind == "chiller" || kind == "coolingtower") otype = ObjectType.Cooler;
                else if (kind == "psv") otype = ObjectType.Valve;
                else otype = ObjectType.Tank;

                ISimulationObject uo = sim.AddObject(otype, x, y, tag);
                uo.PropertyPackage = ppPR;
                eqCount++;

                // Wire Inlet
                MaterialStream feedMs;
                if (ins.Count == 0)
                {
                    double dP = (kind == "pump" || kind == "compressor" || kind == "blower") ? -0.2 : 0.0;
                    double dT = (kind == "boiler" || kind == "heatpump") ? -40.0 : 0.0;
                    var refOut = outs.Count > 0 ? outs[0] : null;
                    feedMs = makeAuxStream("FEED-" + tag, x - 110, y, refOut, dT, dP);
                }
                else if (ins.Count == 1)
                {
                    feedMs = streamObjById[ToStr(ins[0], "id", "")];
                }
                else
                {
                    // Multiple streams feeding single-inlet unit (e.g., P-102 or ST-501) -> insert Mixer!
                    ISimulationObject mix = sim.AddObject(ObjectType.NodeIn, x - 120, y, "MIX-" + tag);
                    mix.PropertyPackage = ppPR;
                    for (int k = 0; k < ins.Count && k < 6; k++)
                    {
                        var sIn = streamObjById[ToStr(ins[k], "id", "")];
                        TryConnect(sim, sIn.GraphicObject, mix.GraphicObject, 0, k, ref connCount);
                    }
                    feedMs = makeAuxStream("M-" + tag, x - 60, y, ins[0], 0.0, 0.0);
                    TryConnect(sim, mix.GraphicObject, feedMs.GraphicObject, 0, 0, ref connCount);
                }
                TryConnect(sim, feedMs.GraphicObject, uo.GraphicObject, 0, 0, ref connCount);

                // Wire Outlet
                MaterialStream prodMs;
                if (outs.Count == 0)
                {
                    double dT = (kind == "coolingtower" || kind == "chiller") ? -10.0 : 0.0;
                    double dP = (kind == "psv") ? -1.0 : 0.0;
                    var refIn = ins.Count > 0 ? ins[0] : null;
                    prodMs = makeAuxStream("OUT-" + tag, x + 110, y, refIn, dT, dP);
                    TryConnect(sim, uo.GraphicObject, prodMs.GraphicObject, 0, 0, ref connCount);
                }
                else if (outs.Count == 1)
                {
                    prodMs = streamObjById[ToStr(outs[0], "id", "")];
                    TryConnect(sim, uo.GraphicObject, prodMs.GraphicObject, 0, 0, ref connCount);
                }
                else
                {
                    prodMs = makeAuxStream("P-" + tag, x + 65, y, outs[0], 0.0, 0.0);
                    TryConnect(sim, uo.GraphicObject, prodMs.GraphicObject, 0, 0, ref connCount);
                    ISimulationObject tee = sim.AddObject(ObjectType.NodeOut, x + 125, y, "TEE-" + tag);
                    tee.PropertyPackage = ppPR;
                    TryConnect(sim, prodMs.GraphicObject, tee.GraphicObject, 0, 0, ref connCount);
                    for (int k = 0; k < outs.Count && k < 3; k++)
                    {
                        var sOut = streamObjById[ToStr(outs[k], "id", "")];
                        TryConnect(sim, tee.GraphicObject, sOut.GraphicObject, k, 0, ref connCount);
                    }
                }

                // Wire Energy Stream
                AttachEnergyStream(sim, uo, otype, tag, x, y, ref connCount);
                continue;
            }

            // --- CASE C: Multi-Inlet / Multi-Outlet Separators, Columns, Vessels, Reactors, Dryers, Electrolyzers ---
            ObjectType vType = (kind == "dryer" && ins.Count <= 1 && outs.Count <= 2)
                ? ObjectType.ComponentSeparator
                : ObjectType.Vessel;
            ISimulationObject vessel = sim.AddObject(vType, x, y, tag);
            vessel.PropertyPackage = ppPR;
            eqCount++;

            // Wire Inlets (Vessel supports IN[0..5]; ComponentSeparator supports IN[0])
            if (ins.Count == 0)
            {
                var refOut = outs.Count > 0 ? outs[0] : null;
                var feedMs = makeAuxStream("FEED-" + tag, x - 110, y, refOut, 0.0, 0.2);
                TryConnect(sim, feedMs.GraphicObject, vessel.GraphicObject, 0, 0, ref connCount);
            }
            else
            {
                for (int k = 0; k < ins.Count && k < 6; k++)
                {
                    var sIn = streamObjById[ToStr(ins[k], "id", "")];
                    TryConnect(sim, sIn.GraphicObject, vessel.GraphicObject, 0, k, ref connCount);
                }
            }

            // Partition outlets into Vapor-like, Liquid-like, and Relief (to PSV)
            var vapOuts = new List<Dictionary<string, object>>();
            var liqOuts = new List<Dictionary<string, object>>();
            Dictionary<string, object> psvOut = null;

            foreach (var o in outs)
            {
                string destId = ToStr(o, "toId", "");
                bool toPsv = eqById.ContainsKey(destId) && string.Equals(ToStr(eqById[destId], "kind", ""), "psv", StringComparison.OrdinalIgnoreCase);
                if (toPsv && vType == ObjectType.Vessel && psvOut == null)
                {
                    psvOut = o;
                }
                else if (IsVaporLike(ToStr(o, "phase", "")))
                {
                    vapOuts.Add(o);
                }
                else
                {
                    liqOuts.Add(o);
                }
            }

            // Wire Vapor Outlet (OUT[0])
            if (vapOuts.Count == 0)
            {
                var refSt = ins.Count > 0 ? ins[0] : (outs.Count > 0 ? outs[0] : null);
                var vMs = makeAuxStream("VAP-" + tag, x + 90, y - 65, refSt, 0.0, 0.0);
                TryConnect(sim, vessel.GraphicObject, vMs.GraphicObject, 0, 0, ref connCount);
            }
            else if (vapOuts.Count == 1)
            {
                var vMs = streamObjById[ToStr(vapOuts[0], "id", "")];
                TryConnect(sim, vessel.GraphicObject, vMs.GraphicObject, 0, 0, ref connCount);
            }
            else
            {
                var vMid = makeAuxStream("OVHD-" + tag, x + 65, y - 55, vapOuts[0], 0.0, 0.0);
                TryConnect(sim, vessel.GraphicObject, vMid.GraphicObject, 0, 0, ref connCount);
                ISimulationObject teeV = sim.AddObject(ObjectType.NodeOut, x + 125, y - 55, "TEE-" + tag + "-V");
                teeV.PropertyPackage = ppPR;
                TryConnect(sim, vMid.GraphicObject, teeV.GraphicObject, 0, 0, ref connCount);
                for (int k = 0; k < vapOuts.Count && k < 3; k++)
                {
                    var vo = streamObjById[ToStr(vapOuts[k], "id", "")];
                    TryConnect(sim, teeV.GraphicObject, vo.GraphicObject, k, 0, ref connCount);
                }
            }

            // Wire Liquid Outlet (OUT[1])
            if (liqOuts.Count == 0)
            {
                var refSt = ins.Count > 0 ? ins[0] : (outs.Count > 0 ? outs[0] : null);
                var lMs = makeAuxStream("LIQ-" + tag, x + 90, y + 65, refSt, 0.0, 0.0);
                TryConnect(sim, vessel.GraphicObject, lMs.GraphicObject, 1, 0, ref connCount);
            }
            else if (liqOuts.Count == 1)
            {
                var lMs = streamObjById[ToStr(liqOuts[0], "id", "")];
                TryConnect(sim, vessel.GraphicObject, lMs.GraphicObject, 1, 0, ref connCount);
            }
            else
            {
                var lMid = makeAuxStream("BTM-" + tag, x + 65, y + 55, liqOuts[0], 0.0, 0.0);
                TryConnect(sim, vessel.GraphicObject, lMid.GraphicObject, 1, 0, ref connCount);
                ISimulationObject teeL = sim.AddObject(ObjectType.NodeOut, x + 125, y + 55, "TEE-" + tag + "-L");
                teeL.PropertyPackage = ppPR;
                TryConnect(sim, lMid.GraphicObject, teeL.GraphicObject, 0, 0, ref connCount);
                for (int k = 0; k < liqOuts.Count && k < 3; k++)
                {
                    var lo = streamObjById[ToStr(liqOuts[k], "id", "")];
                    TryConnect(sim, teeL.GraphicObject, lo.GraphicObject, k, 0, ref connCount);
                }
            }

            // Wire Relief Valve Outlet (OUT[3] on DWSIM Vessel!)
            if (psvOut != null && vType == ObjectType.Vessel)
            {
                var rMs = streamObjById[ToStr(psvOut, "id", "")];
                TryConnect(sim, vessel.GraphicObject, rMs.GraphicObject, 3, 0, ref connCount);
            }
        }

        interf.SaveFlowsheet(sim, outPath, true);
        try { interf.ReleaseResources(); } catch { }

        return string.Format(
            CultureInfo.InvariantCulture,
            "DWSIM_OK|Compounds={0}|Equipment={1}|PrimaryStreams={2}|TotalFlashed={3}|Connections={4}|File={5}",
            compounds.Length, eqCount, stList.Count, flashedCount, connCount, outPath
        );
    }
}
'@

Add-Type -TypeDefinition $csharp -ReferencedAssemblies $refs
$result = [SuperChEDwsimBuilder]::Build($dwsimDir, $absJson, $absOut)
Write-Output $result
