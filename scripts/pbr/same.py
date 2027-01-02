# How far pictures are from the first one: python scripts/pbr/same.py first.png other.png ...
import sys
import numpy as np
from PIL import Image
a = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(int)
for f in sys.argv[2:]:
    d = np.abs(a - np.asarray(Image.open(f).convert('RGB')).astype(int)); print(f.split('/')[-1], 'largest', d.max(), 'px touched', f'{(d.max(2) > 0).mean():.4%}', 'mean', round(float(d.mean()), 4))
