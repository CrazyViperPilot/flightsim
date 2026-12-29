#!/usr/bin/env python3
"""Native JSBSim 1.2.4 reference run for tools/verify-fdm.mjs."""
from pathlib import Path
import jsbsim

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'public' / 'jsbsim'

# Native JSBSim expects a conventional aircraft/<name>/<name>.xml tree.
compat = ROOT / '.cache' / 'native-jsbsim'
(compat / 'aircraft' / 'f16').mkdir(parents=True, exist_ok=True)
(compat / 'engine').mkdir(parents=True, exist_ok=True)
(compat / 'aircraft' / 'f16' / 'Systems').mkdir(parents=True, exist_ok=True)
for src, dst in [(DATA/'f16.xml',compat/'aircraft'/'f16'/'f16.xml'),(DATA/'F110-GE-129.xml',compat/'engine'/'F110-GE-129.xml'),(DATA/'direct.xml',compat/'engine'/'direct.xml'),(DATA/'Systems'/'hook.xml',compat/'aircraft'/'f16'/'Systems'/'hook.xml'),(DATA/'Systems'/'pushback.xml',compat/'aircraft'/'f16'/'Systems'/'pushback.xml')]:
    if not dst.exists(): dst.symlink_to(src.resolve())
fdm = jsbsim.FGFDMExec(str(compat))
fdm.set_debug_level(0)
fdm.set_dt(1.0 / 120.0)
fdm.set_aircraft_path('aircraft')
fdm.set_engine_path('engine')
fdm.set_systems_path('aircraft')
fdm.set_root_dir(str(compat))
if not fdm.load_model('f16'):
    raise SystemExit('load_model(f16) failed')
for path, value in {
    'ic/h-sl-ft':10000, 'ic/vt-kts':250, 'ic/psi-true-deg':0,
    'ic/lat-gc-deg':37, 'ic/long-gc-deg':-122,
    'ic/terrain-elevation-ft':0,
    'fcs/throttle-cmd-norm':0.7, 'fcs/aileron-cmd-norm':0,
    'fcs/elevator-cmd-norm':0, 'fcs/rudder-cmd-norm':0,
}.items():
    fdm[path] = value
if not fdm.run_ic():
    raise SystemExit('run_ic failed')
fdm['simulation/do_simple_trim'] = 0
fdm['propulsion/set-running'] = -1
keys=['position/h-sl-ft','velocities/vt-fps','attitude/theta-deg','attitude/phi-deg','aero/alpha-deg','accelerations/Nz','fcs/elevator-cmd-norm','fcs/throttle-cmd-norm']
def sample():
    return {k:round(float(fdm[k]),4) for k in keys}
print('initial',sample())
for _ in range(1200):
    if not fdm.run():
        raise SystemExit('simulation stopped before 10s')
print('after 10 s',sample())
