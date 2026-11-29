"""Turn a leaf photo into a Y4M video file that Chromium can use as a fake webcam in e2e tests.

Usage: python make_fake_camera.py <photo.jpg> <out.y4m> [width height cover|contain|inside]
Default: the photo fills a 640x480 landscape frame (webcam).
  contain: the leaf fills the frame width (letterboxed).
  inside : the whole leaf sits in the middle at 40% of the frame width, as the app tells farmers to hold it
           ("fit the leaf inside the box"). Used for the phone test: Chromium's fake camera turns a portrait
           source into a square 720x720 feed, and on a 390 px phone screen the scan box then covers only the
           middle half of the frame, so a frame-filling leaf would show only its centre (measured: model v2
           answers "not sure", 0.761, on that crop; 0.90-0.98 when 60-100% of the leaf is in the box).
Converted to YUV 4:2:0, one frame (Chromium loops it).
"""

import sys

import numpy as np
from PIL import Image, ImageOps

W, H = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (640, 480)
mode = sys.argv[5] if len(sys.argv) > 5 else "cover"
source = Image.open(sys.argv[1]).convert("RGB")
if mode == "contain":
    photo = ImageOps.pad(source, (W, H), Image.Resampling.BICUBIC, color=(38, 44, 36))
elif mode == "inside":
    side = round(0.4 * min(W, H))
    photo = Image.new("RGB", (W, H), (38, 44, 36))
    photo.paste(ImageOps.fit(source, (side, side), Image.Resampling.BICUBIC), ((W - side) // 2, (H - side) // 2))
else:
    photo = ImageOps.fit(source, (W, H), Image.Resampling.BICUBIC)
ycbcr = np.asarray(photo.convert("YCbCr"), dtype=np.float32)
y = ycbcr[:, :, 0].astype(np.uint8)
# 4:2:0 = colour at half resolution: average each 2x2 block
cb = ycbcr[:, :, 1].reshape(H // 2, 2, W // 2, 2).mean(axis=(1, 3)).round().astype(np.uint8)
cr = ycbcr[:, :, 2].reshape(H // 2, 2, W // 2, 2).mean(axis=(1, 3)).round().astype(np.uint8)
with open(sys.argv[2], "wb") as out:
    out.write(f"YUV4MPEG2 W{W} H{H} F15:1 Ip A1:1 C420jpeg\n".encode())
    out.write(b"FRAME\n" + y.tobytes() + cb.tobytes() + cr.tobytes())
