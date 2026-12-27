"""Stitch overlapping Cycles camera crops without changing resolution or samples."""
import argparse
from pathlib import Path
from PIL import Image, ImageStat
parser=argparse.ArgumentParser()
parser.add_argument('source',type=Path)
parser.add_argument('dest',type=Path)
parser.add_argument('--quality',choices=['smoke','draft','ultra'],default='ultra')
parser.add_argument('--local',action='store_true',help='Read .tiles/QUALITY/light/name-tile.png')
parser.add_argument('--lights',nargs='+',default=['day','evening'])
parser.add_argument('--views',nargs='+',default=['living','wide','kitchen','dining','niche','detail','sofaDetail','chairDetail','tv','glass','whole','porch','outKitchen','garden','siteTop','siteSide'])
a=parser.parse_args()
w,h,margin={'smoke':(192,120,4),'draft':(1200,750,24),'ultra':(6144,3840,64)}[a.quality]
for light in a.lights:
    (a.dest/light).mkdir(parents=True,exist_ok=True)
    for view in a.views:
        result=Image.new('RGB',(w,h))
        for i in range(4):
            x,y=i%2*w//2,i//2*h//2
            x0,x1=max(0,x-margin),min(w,x+w//2+margin)
            y0,y1=max(0,y-margin),min(h,y+h//2+margin)
            file=(a.source/a.quality/light/f'{view}-{i}.png' if a.local else a.source/f'unified-gallery-{light}-{view}-{i}'/f'{view}-{i}.png')
            with Image.open(file) as im:
                im.load()
                if im.size!=(x1-x0,y1-y0):
                    raise ValueError(f'{file}: got {im.size}, expected {(x1-x0,y1-y0)}')
                result.paste(im.convert('RGB').crop((x-x0,y-y0,x-x0+w//2,y-y0+h//2)),(x,y))
        if max(ImageStat.Stat(result).stddev)<1:
            raise ValueError(f'Blank render: {light}/{view}')
        dest=a.dest/light/f'{view}.png'
        result.save(dest,compress_level=6)
        print(f'{dest}: {w}x{h}')
