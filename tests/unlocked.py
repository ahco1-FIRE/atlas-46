"""Makes a copy of the app with the lock screen switched off, for tests about other things. The lock screen itself is tested by tests/access.py."""
import os,shutil,subprocess,tempfile
def copy(root):
    t=tempfile.mkdtemp()+'/src';shutil.copytree(root,t,ignore=shutil.ignore_patterns('.git'));g=t+'/app/gate.js';s=open(g).read();assert 'const LOCK = true' in s
    open(g,'w').write(s.replace('const LOCK = true','const LOCK = false'));subprocess.run(['node',t+'/tools/build.mjs'],check=True,capture_output=True);return t
