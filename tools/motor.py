"""Bake pitch-stabilized loops from muted.io's CC0 Performance Cars field recordings."""
from pathlib import Path
from urllib.request import urlretrieve
import numpy as np
import scipy.signal as sig
import soundfile as sf

source=Path('tools/motor.mp3')
if not source.exists():
    urlretrieve('https://muted.io/sounds/2020-11-14-performance-cars-pack-preview/performance-cars-pack-preview.mp3',source)
x,s=sf.read(source)
x=sig.sosfilt(sig.butter(3,38,fs=s,btype='highpass',output='sos'),x,axis=0)
def bake(name,start,end,pitches,hz):
    # Resample in shaft angle, then align the ends on complete cycles.
    a=x[round(start*s):round(end*s)]
    t=np.arange(len(a))
    phase=np.cumsum(np.interp(t,np.linspace(0,len(a)-1,len(pitches)),pitches))/hz
    y=np.column_stack([np.interp(np.arange(int(phase[-1])),phase,c) for c in a.T])
    n=round((len(y)*.78)//(s/hz)*s/hz)
    fade=len(y)-n
    w=np.linspace(0,np.pi/2,fade)[:,None]
    y[:fade]=y[:fade]*np.sin(w)+y[n:]*np.cos(w)
    y=y[:n]
    y=.64*y+.36*y.mean(axis=1,keepdims=True)
    y=np.tanh(y/np.sqrt(np.mean(y*y))*.205)
    y-=y.mean(axis=0)
    sf.write('assets/audio/'+name+'.wav',y,s)
bake('idle',.46,1.42,[70,68,64,63,65,72],65)
bake('launch',42.31,43.39,[55,63,69,74,77,79],70)
bake('pull',51.38,52.68,[104,117,128,140,148,154],130)
bake('howl',34.83,35.40,[151,157,162,166,169,171,170],163)
bake('open',41.55,41.91,[182,180,178,177],178)
bake('top',29.03,29.62,[72,78,83,89,94,101,109],90)
bake('coast',43.77,44.46,[61,58,57,56,55],57)

