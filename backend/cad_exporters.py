"""
SuperChE Phase 3 — Exact 3D CAD & BIM Exporters
  1. ISO 10303-21 STEP AP214 (B-Rep Manifold Solids for SolidWorks / Autodesk Inventor / FreeCAD)
  2. ISO 16739 IFC 4.3 Plant BIM (Sub-Package Systems, Extruded Solids, PropertySets for Plant 3D / Navisworks / Revit)
"""
from __future__ import annotations

import datetime
import math
import uuid
from typing import Any, Dict, List, Tuple


def _fmt(v: float) -> str:
    return f"{v:.4f}"


class _StepBuilder:
    def __init__(self) -> None:
        self.entities: List[str] = []
        self.idx = 0

    def add(self, text: str) -> int:
        self.idx += 1
        self.entities.append(f"#{self.idx}={text};")
        return self.idx

    def pt(self, x: float, y: float, z: float) -> int:
        return self.add(f"CARTESIAN_POINT('',({_fmt(x)},{_fmt(y)},{_fmt(z)}))")

    def dir(self, x: float, y: float, z: float) -> int:
        mag = math.sqrt(x * x + y * y + z * z) or 1.0
        return self.add(f"DIRECTION('',({_fmt(x / mag)},{_fmt(y / mag)},{_fmt(z / mag)}))")

    def add_box_solid(self, name: str, cx: float, cy: float, cz: float, w: float, h: float, d: float) -> int:
        """Builds a valid 6-face closed MANIFOLD_SOLID_BREP rectangular prism (units in mm)."""
        # Convert meters to mm for standard mechanical CAD STEP (SolidWorks/Inventor)
        x0, x1 = (cx - w / 2) * 1000, (cx + w / 2) * 1000
        y0, y1 = (cy) * 1000, (cy + h) * 1000
        z0, z1 = (cz - d / 2) * 1000, (cz + d / 2) * 1000

        corners = [
            (x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
            (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1),
        ]
        vp = [self.add(f"VERTEX_POINT('',#{self.pt(*c)})") for c in corners]

        def face_quad(i0: int, i1: int, i2: int, i3: int, nx: float, ny: float, nz: float) -> int:
            idxs = [i0, i1, i2, i3]
            oes = []
            for k in range(4):
                a, b = idxs[k], idxs[(k + 1) % 4]
                ca, cb = corners[a], corners[b]
                dx, dy, dz = cb[0] - ca[0], cb[1] - ca[1], cb[2] - ca[2]
                ln = math.sqrt(dx * dx + dy * dy + dz * dz) or 1.0
                vec = self.add(f"VECTOR('',#{self.dir(dx, dy, dz)},{_fmt(ln)})")
                line = self.add(f"LINE('',#{self.pt(*ca)},#{vec})")
                ec = self.add(f"EDGE_CURVE('',#{vp[a]},#{vp[b]},#{line},.T.)")
                oes.append(self.add(f"ORIENTED_EDGE('',*,*,#{ec},.T.)"))
            loop = self.add(f"EDGE_LOOP('',({','.join(f'#{e}' for e in oes)}))")
            bound = self.add(f"FACE_OUTER_BOUND('',#{loop},.T.)")
            ref_x = (1.0, 0.0, 0.0) if abs(nx) < 0.9 else (0.0, 1.0, 0.0)
            ax = self.add(f"AXIS2_PLACEMENT_3D('',#{self.pt(*corners[i0])},#{self.dir(nx, ny, nz)},#{self.dir(*ref_x)})")
            pl = self.add(f"PLANE('',#{ax})")
            return self.add(f"ADVANCED_FACE('',(#{bound}),#{pl},.T.)")

        faces = [
            face_quad(0, 3, 2, 1, 0, 0, -1),
            face_quad(4, 5, 6, 7, 0, 0, 1),
            face_quad(0, 1, 5, 4, 0, -1, 0),
            face_quad(3, 7, 6, 2, 0, 1, 0),
            face_quad(0, 4, 7, 3, -1, 0, 0),
            face_quad(1, 2, 6, 5, 1, 0, 0),
        ]
        shell = self.add(f"CLOSED_SHELL('',({','.join(f'#{f}' for f in faces)}))")
        return self.add(f"MANIFOLD_SOLID_BREP('{name}',#{shell})")

    def add_cylinder_solid(
        self,
        name: str,
        p0: Tuple[float, float, float],
        p1: Tuple[float, float, float],
        radius_m: float,
    ) -> int:
        """Builds an exact 3-face closed B-Rep cylinder (2 planar caps + 1 CYLINDRICAL_SURFACE)."""
        x0, y0, z0 = p0[0] * 1000, p0[1] * 1000, p0[2] * 1000
        x1, y1, z1 = p1[0] * 1000, p1[1] * 1000, p1[2] * 1000
        r_mm = max(15.0, radius_m * 1000)

        dx, dy, dz = x1 - x0, y1 - y0, z1 - z0
        mag = math.sqrt(dx * dx + dy * dy + dz * dz)
        if mag < 1.0:
            dy = 100.0
            mag = 100.0
        ux, uy, uz = dx / mag, dy / mag, dz / mag

        # Build orthonormal perpendicular vector rx
        if abs(ux) < 0.8:
            rx, ry, rz = 0.0, -uz, uy
        else:
            rx, ry, rz = -uz, 0.0, ux
        rm = math.sqrt(rx * rx + ry * ry + rz * rz) or 1.0
        rx, ry, rz = rx / rm, ry / rm, rz / rm

        ax0 = self.add(f"AXIS2_PLACEMENT_3D('',#{self.pt(x0, y0, z0)},#{self.dir(ux, uy, uz)},#{self.dir(rx, ry, rz)})")
        ax1 = self.add(f"AXIS2_PLACEMENT_3D('',#{self.pt(x1, y1, z1)},#{self.dir(ux, uy, uz)},#{self.dir(rx, ry, rz)})")

        v0 = self.add(f"VERTEX_POINT('',#{self.pt(x0 + rx * r_mm, y0 + ry * r_mm, z0 + rz * r_mm)})")
        v1 = self.add(f"VERTEX_POINT('',#{self.pt(x1 + rx * r_mm, y1 + ry * r_mm, z1 + rz * r_mm)})")

        c0 = self.add(f"CIRCLE('',#{ax0},{_fmt(r_mm)})")
        c1 = self.add(f"CIRCLE('',#{ax1},{_fmt(r_mm)})")
        ec0 = self.add(f"EDGE_CURVE('',#{v0},#{v0},#{c0},.T.)")
        ec1 = self.add(f"EDGE_CURVE('',#{v1},#{v1},#{c1},.T.)")

        # Bottom cap
        oe0_b = self.add(f"ORIENTED_EDGE('',*,*,#{ec0},.F.)")
        l0_b = self.add(f"EDGE_LOOP('',(#{oe0_b}))")
        fb0 = self.add(f"FACE_OUTER_BOUND('',#{l0_b},.T.)")
        pl0 = self.add(f"PLANE('',#{ax0})")
        f_bot = self.add(f"ADVANCED_FACE('',(#{fb0}),#{pl0},.F.)")

        # Top cap
        oe1_t = self.add(f"ORIENTED_EDGE('',*,*,#{ec1},.T.)")
        l1_t = self.add(f"EDGE_LOOP('',(#{oe1_t}))")
        fb1 = self.add(f"FACE_OUTER_BOUND('',#{l1_t},.T.)")
        pl1 = self.add(f"PLANE('',#{ax1})")
        f_top = self.add(f"ADVANCED_FACE('',(#{fb1}),#{pl1},.T.)")

        # Cylindrical lateral surface
        oe0_s = self.add(f"ORIENTED_EDGE('',*,*,#{ec0},.T.)")
        oe1_s = self.add(f"ORIENTED_EDGE('',*,*,#{ec1},.F.)")
        l_s0 = self.add(f"EDGE_LOOP('',(#{oe0_s}))")
        l_s1 = self.add(f"EDGE_LOOP('',(#{oe1_s}))")
        fb_s0 = self.add(f"FACE_BOUND('',#{l_s0},.T.)")
        fb_s1 = self.add(f"FACE_BOUND('',#{l_s1},.T.)")
        cyl_surf = self.add(f"CYLINDRICAL_SURFACE('',#{ax0},{_fmt(r_mm)})")
        f_cyl = self.add(f"ADVANCED_FACE('',(#{fb_s0},#{fb_s1}),#{cyl_surf},.T.)")

        shell = self.add(f"CLOSED_SHELL('',(#{f_bot},#{f_top},#{f_cyl}))")
        return self.add(f"MANIFOLD_SOLID_BREP('{name}',#{shell})")


def generate_step_ap214(payload: Dict[str, Any]) -> str:
    """Exports the complete 3D SuperChE Plant (Equipment + 3D Pipe Runs) as ISO 10303-21 STEP AP214."""
    active = payload.get("active", {})
    equipment: List[Dict[str, Any]] = active.get("equipment", [])
    streams: List[Dict[str, Any]] = active.get("streams", [])
    now_iso = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S")

    sb = _StepBuilder()

    # Standard STEP AP214 Assembly Context
    app_ctx = sb.add("APPLICATION_CONTEXT('automotive_design')")
    sb.add(f"APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,#{app_ctx})")
    prod_ctx = sb.add(f"PRODUCT_CONTEXT('',#{app_ctx},'mechanical')")
    prod = sb.add(f"PRODUCT('SuperChE_CO2_Plant','SuperChE 3D Chemical Plant','',(#{prod_ctx}))")
    pdf = sb.add(f"PRODUCT_DEFINITION_FORMATION('0A','',#{prod})")
    pdc = sb.add(f"PRODUCT_DEFINITION_CONTEXT('part definition',#{app_ctx},'design')")
    pd = sb.add(f"PRODUCT_DEFINITION('design','',#{pdf},#{pdc})")
    pds = sb.add(f"PRODUCT_DEFINITION_SHAPE('','',#{pd})")

    # Units (Millimeters + Radians)
    u_len = sb.add("(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))")
    u_ang = sb.add("(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))")
    u_sol = sb.add("(NAMED_UNIT(*)SOLID_ANGLE_UNIT()SI_UNIT($,.STERADIAN.))")
    unc = sb.add(f"UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(0.01),#{u_len},'distance_accuracy_value','confusion accuracy')")
    rep_ctx = sb.add(
        f"(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#{unc}))"
        f"GLOBAL_UNIT_ASSIGNED_CONTEXT((#{u_len},#{u_ang},#{u_sol}))"
        f"REPRESENTATION_CONTEXT('SuperChE','3D'))"
    )
    origin_ax = sb.add(f"AXIS2_PLACEMENT_3D('',#{sb.pt(0, 0, 0)},#{sb.dir(0, 0, 1)},#{sb.dir(1, 0, 0)})")

    solid_ids: List[int] = [origin_ax]

    # 1. Equipment Solids
    for eq in equipment:
        tag = str(eq.get("tag", eq.get("id", "EQ"))).replace("'", "")
        kind = eq.get("kind", "vessel")
        pos = eq.get("position", {"x": 0, "y": 0, "z": 0})
        geo = eq.get("geometry", {})
        bb = geo.get("boundingBox", {"width": 2.0, "height": 2.0, "depth": 2.0})
        x, y, z = float(pos["x"]), float(pos["y"]), float(pos["z"])

        if kind in ("column", "tank", "psv", "reactor"):
            rad = float(geo.get("diameter_m", bb["width"])) / 2.0
            h = float(geo.get("height_m", bb["height"]))
            solid_ids.append(sb.add_cylinder_solid(tag, (x, y, z), (x, y + h, z), rad))
        elif kind in ("reboiler", "vessel", "bullet"):
            rad = float(geo.get("diameter_m", 1.5)) / 2.0
            length = float(geo.get("length_m", bb["width"]))
            cy = y + 1.2 + rad
            solid_ids.append(sb.add_cylinder_solid(tag, (x - length / 2, cy, z), (x + length / 2, cy, z), rad))
        else:
            solid_ids.append(
                sb.add_box_solid(tag, x, y, z, float(bb["width"]), float(bb["height"]), float(bb["depth"]))
            )

    # 2. 3D Orthogonal Pipe Run Solids (including Thermal Expansion U-Loops!)
    for st in streams:
        if not st.get("activeInCase", True):
            continue
        wps = st.get("waypoints", [])
        nps = float(st.get("nominalSize_in", 6))
        rad = max(0.06, (nps * 0.0254) / 2.0)
        sid = str(st.get("id", "PIPE"))
        for i in range(len(wps) - 1):
            a, b = wps[i], wps[i + 1]
            p0 = (float(a["x"]), float(a["y"]), float(a["z"]))
            p1 = (float(b["x"]), float(b["y"]), float(b["z"]))
            if math.dist(p0, p1) > 0.1:
                solid_ids.append(sb.add_cylinder_solid(f"{sid}_SEG{i+1}", p0, p1, rad))

    sr = sb.add(f"ADVANCED_BREP_SHAPE_REPRESENTATION('SuperChE_Plant',({','.join(f'#{i}' for i in solid_ids)}),#{rep_ctx})")
    sb.add(f"SHAPE_DEFINITION_REPRESENTATION(#{pds},#{sr})")

    header = [
        "ISO-10303-21;",
        "HEADER;",
        "FILE_DESCRIPTION(('SuperChE 3D Chemical Plant B-Rep Assembly'),'2;1');",
        f"FILE_NAME('SuperChE_Plant.stp','{now_iso}',('SuperChE Platform'),('SuperChE'),'SuperChE B-Rep Kernel','SuperChE Phase 3','');",
        "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));",
        "ENDSEC;",
        "DATA;",
    ]
    return "\n".join(header + sb.entities + ["ENDSEC;", "END-ISO-10303-21;"])


def _ifc_guid() -> str:
    return uuid.uuid4().hex[:22].upper()


def generate_ifc43(payload: Dict[str, Any]) -> str:
    """Exports the SuperChE 3D Plant as an ISO 16739 IFC4X3 Plant BIM model with Sub-Package Systems & PropertySets."""
    active = payload.get("active", {})
    equipment: List[Dict[str, Any]] = active.get("equipment", [])
    streams: List[Dict[str, Any]] = active.get("streams", [])
    packages: List[Dict[str, Any]] = active.get("packages", [])
    now_iso = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S")

    lines: List[str] = []
    idx = 0

    def add(s: str) -> int:
        nonlocal idx
        idx += 1
        lines.append(f"#{idx}={s};")
        return idx

    org = add("IFCORGANIZATION($,'SuperChE Digital Engineering',$,$,$)")
    person = add("IFCPERSON($,'Engineer','SuperChE',$,$,$,$,$)")
    po = add(f"IFCPERSONANDORGANIZATION(#{person},#{org},$)")
    app = add(f"IFCAPPLICATION(#{org},'3.0','SuperChE Platform','SUPERCHE')")
    oh = add(f"IFCOWNERHISTORY(#{po},#{app},$,.ADDED.,$,$,$,1765400000)")

    u_len = add("IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)")
    u_area = add("IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)")
    u_vol = add("IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)")
    u_assign = add(f"IFCUNITASSIGNMENT((#{u_len},#{u_area},#{u_vol}))")

    pt0 = add("IFCCARTESIANPOINT((0.,0.,0.))")
    dz = add("IFCDIRECTION((0.,0.,1.))")
    dx = add("IFCDIRECTION((1.,0.,0.))")
    wcs = add(f"IFCAXIS2PLACEMENT3D(#{pt0},#{dz},#{dx})")
    ctx = add(f"IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#{wcs},$)")
    subctx = add(f"IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,#{ctx},$,.MODEL_VIEW.,$)")

    proj = add(f"IFCPROJECT('{_ifc_guid()}',#{oh},'SuperChE_CCUS_Plant','500 TPD CO2 Capture Plant',$,$,$,(#{ctx}),#{u_assign})")
    site_pl = add(f"IFCLOCALPLACEMENT($,#{wcs})")
    site = add(f"IFCSITE('{_ifc_guid()}',#{oh},'PlantSite','CCUS Plot',$,#{site_pl},$,$,.ELEMENT.,$,$,$,$,$)")
    fac_pl = add(f"IFCLOCALPLACEMENT(#{site_pl},#{wcs})")
    fac = add(f"IFCFACILITY('{_ifc_guid()}',#{oh},'CO2_Capture_Facility','ISBL+OSBL Plant',$,#{fac_pl},$,$,.ELEMENT.)")

    add(f"IFCRELAGGREGATES('{_ifc_guid()}',#{oh},$,$,#{proj},(#{site}))")
    add(f"IFCRELAGGREGATES('{_ifc_guid()}',#{oh},$,$,#{site},(#{fac}))")

    contained_ids: List[int] = []
    pkg_members: Dict[str, List[int]] = {p["id"]: [] for p in packages}

    # 1. Equipment Entities (IFC4X3 Distribution Elements + Extruded 3D Solids + PropertySets)
    for eq in equipment:
        tag = str(eq.get("tag", eq.get("id", "EQ"))).replace("'", "")
        name = str(eq.get("name", "")).replace("'", "")
        pkg_id = eq.get("subPackage", "CORE")
        pos = eq.get("position", {"x": 0, "y": 0, "z": 0})
        geo = eq.get("geometry", {})
        bb = geo.get("boundingBox", {"width": 2.0, "height": 2.0, "depth": 2.0})
        # Map SuperChE (X=East, Y=Up, Z=North) -> IFC (X=East, Y=-North, Z=Up)
        ix, iy, iz = float(pos["x"]), -float(pos["z"]), float(pos["y"])

        p_loc = add(f"IFCCARTESIANPOINT(({_fmt(ix)},{_fmt(iy)},{_fmt(iz)}))")
        ax = add(f"IFCAXIS2PLACEMENT3D(#{p_loc},#{dz},#{dx})")
        lpl = add(f"IFCLOCALPLACEMENT(#{fac_pl},#{ax})")

        if eq.get("kind") in ("column", "tank", "psv", "reactor"):
            rad = float(geo.get("diameter_m", bb["width"])) / 2.0
            h = float(geo.get("height_m", bb["height"]))
            prof = add(f"IFCCIRCLEPROFILEDEF(.AREA.,'{tag}',$,{_fmt(rad)})")
        else:
            h = float(bb["height"])
            prof = add(f"IFCRECTANGLEPROFILEDEF(.AREA.,'{tag}',$,{_fmt(float(bb['width']))},{_fmt(float(bb['depth']))})")

        solid = add(f"IFCEXTRUDEDAREASOLID(#{prof},#{wcs},#{dz},{_fmt(max(0.3, h))})")
        srep = add(f"IFCSHAPEREPRESENTATION(#{subctx},'Body','SweptSolid',(#{solid}))")
        pds = add(f"IFCPRODUCTDEFINITIONSHAPE($,$,(#{srep}))")

        ifc_class = (
            "IFCTANK" if eq.get("kind") in ("column", "tank", "vessel", "bullet")
            else "IFCPUMP" if eq.get("kind") == "pump"
            else "IFCCOMPRESSOR" if eq.get("kind") in ("compressor", "blower")
            else "IFCHEATEXCHANGER" if eq.get("kind") in ("exchanger", "reboiler", "chiller")
            else "IFCCOOLINGTOWER" if eq.get("kind") == "coolingtower"
            else "IFCBOILER" if eq.get("kind") == "boiler"
            else "IFCBUILDINGELEMENTPROXY"
        )
        ent = add(f"{ifc_class}('{_ifc_guid()}',#{oh},'{tag}','{name}',$,#{lpl},#{pds},'{tag}')")
        contained_ids.append(ent)
        pkg_members.setdefault(pkg_id, []).append(ent)

        # Attach Engineering PropertySet (Pset_SuperChE_Engineering)
        props = [
            add(f"IFCPROPERTYSINGLEVALUE('SubPackage',$,IFCLABEL('{pkg_id}'),$)"),
            add(f"IFCPROPERTYSINGLEVALUE('Material',$,IFCLABEL('{str(eq.get('material','')).replace(chr(39),'')}'),$)"),
            add(f"IFCPROPERTYSINGLEVALUE('DesignPressure_bara',$,IFCREAL({float(eq.get('designPressure_bara',1.5))}),$)"),
            add(f"IFCPROPERTYSINGLEVALUE('DesignTemp_C',$,IFCREAL({float(eq.get('designTemp_C',100))}),$)"),
            add(f"IFCPROPERTYSINGLEVALUE('Power_kW',$,IFCREAL({float(eq.get('power_kW',0))}),$)"),
            add(f"IFCPROPERTYSINGLEVALUE('ThermalDuty_MW',$,IFCREAL({float(eq.get('duty_MW',0))}),$)"),
        ]
        pset = add(f"IFCPROPERTYSET('{_ifc_guid()}',#{oh},'Pset_SuperChE_Engineering',$,({','.join(f'#{p}' for p in props)}))")
        add(f"IFCRELDEFINESBYPROPERTIES('{_ifc_guid()}',#{oh},$,$,(#{ent}),#{pset})")

    # 2. Piping Segments (IFCPIPESEGMENT)
    for st in streams:
        if not st.get("activeInCase", True):
            continue
        wps = st.get("waypoints", [])
        nps = float(st.get("nominalSize_in", 6))
        rad = max(0.05, (nps * 0.0254) / 2.0)
        line_no = str(st.get("lineNumber", st.get("id", "LINE"))).replace("'", "")
        for i in range(len(wps) - 1):
            a, b = wps[i], wps[i + 1]
            p0 = (float(a["x"]), -float(a["z"]), float(a["y"]))
            p1 = (float(b["x"]), -float(b["z"]), float(b["y"]))
            seg_len = math.dist(p0, p1)
            if seg_len < 0.15:
                continue
            dir_v = ((p1[0] - p0[0]) / seg_len, (p1[1] - p0[1]) / seg_len, (p1[2] - p0[2]) / seg_len)
            d_ent = add(f"IFCDIRECTION(({_fmt(dir_v[0])},{_fmt(dir_v[1])},{_fmt(dir_v[2])}))")
            p_ent = add(f"IFCCARTESIANPOINT(({_fmt(p0[0])},{_fmt(p0[1])},{_fmt(p0[2])}))")
            ax = add(f"IFCAXIS2PLACEMENT3D(#{p_ent},#{d_ent},$)")
            lpl = add(f"IFCLOCALPLACEMENT(#{fac_pl},#{ax})")
            prof = add(f"IFCCIRCLEPROFILEDEF(.AREA.,'{st['id']}',$,{_fmt(rad)})")
            solid = add(f"IFCEXTRUDEDAREASOLID(#{prof},#{wcs},#{dz},{_fmt(seg_len)})")
            srep = add(f"IFCSHAPEREPRESENTATION(#{subctx},'Body','SweptSolid',(#{solid}))")
            pds = add(f"IFCPRODUCTDEFINITIONSHAPE($,$,(#{srep}))")
            pseg = add(f"IFCPIPESEGMENT('{_ifc_guid()}',#{oh},'{st['id']}_S{i+1}','{line_no}',$,#{lpl},#{pds},'{line_no}',.RIGIDSEGMENT.)")
            contained_ids.append(pseg)

    if contained_ids:
        add(f"IFCRELCONTAINEDINSPATIALSTRUCTURE('{_ifc_guid()}',#{oh},$,$,({','.join(f'#{c}' for c in contained_ids)}),#{fac})")

    # 3. Group Equipment into IFC Sub-Package Systems
    for pkg in packages:
        pid = pkg["id"]
        members = pkg_members.get(pid, [])
        if not members:
            continue
        sys_ent = add(f"IFCSYSTEM('{_ifc_guid()}',#{oh},'{pid}','{str(pkg.get('name','')).replace(chr(39),'')}','{str(pkg.get('selectedVendor','')).replace(chr(39),'')}')")
        add(f"IFCRELASSIGNSTOGROUP('{_ifc_guid()}',#{oh},$,$,({','.join(f'#{m}' for m in members)}),$,#{sys_ent})")

    header = [
        "ISO-10303-21;",
        "HEADER;",
        "FILE_DESCRIPTION(('ViewDefinition [ReferenceView_V1.2]'),'2;1');",
        f"FILE_NAME('SuperChE_Plant.ifc','{now_iso}',('SuperChE'),('SuperChE Digital Engineering'),'SuperChE IFC 4.3 Exporter','SuperChE Phase 3','');",
        "FILE_SCHEMA(('IFC4X3_ADD2'));",
        "ENDSEC;",
        "DATA;",
    ]
    return "\n".join(header + lines + ["ENDSEC;", "END-ISO-10303-21;"])
