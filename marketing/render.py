#!/usr/bin/env python3
"""Create caption-led 24-second OwlFly commercials from verified gameplay.
Requires Pillow, numpy and ffmpeg/ffprobe. Never edits the input game/video.
"""
import argparse, hashlib, json, math, subprocess, wave
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import numpy as np

W,H,FPS=1080,1920,30
FONT=Path('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf')
REGULAR=Path('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf')
def run(*xs):
    subprocess.run([str(x) for x in xs],check=True)
def probe(file):
    return json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(file)]))
def sha(file):
    return hashlib.sha256(Path(file).read_bytes()).hexdigest()
def fitted(text, max_w=900, desired=108, regular=False):
    f=REGULAR if regular else FONT
    size=desired
    while size>24:
        font=ImageFont.truetype(str(f),size)
        if font.getlength(text)<=max_w:return font
        size-=2
    return ImageFont.truetype(str(f),size)
def backdrop():
    top=np.array([12,10,28]);bottom=np.array([39,19,55])
    gradient=np.linspace(top,bottom,H).astype(np.uint8)
    return Image.fromarray(np.repeat(gradient[:,None,:],W,axis=1),'RGB')
BASE=backdrop()
def line(draw, text, y, size=96, color='#F7F2FC', regular=False):
    draw.text((W//2,y),text,font=fitted(text,900,size,regular),fill=color,anchor='mm')
def title(path, lines, accent_last=False):
    im=BASE.copy();d=ImageDraw.Draw(im)
    for i,t in enumerate(lines):
        y=770+(i-(len(lines)-1)/2)*145
        line(d,t,y,105,'#FFD28B' if accent_last and i==len(lines)-1 else '#F7F2FC')
    im.save(path)
def end_card(folder,icon):
    folder.mkdir(exist_ok=True)
    art=Image.open(icon).convert('RGBA')
    art.thumbnail((250,250),Image.Resampling.LANCZOS)
    for i in range(90):
        t=i/FPS
        im=BASE.copy();d=ImageDraw.Draw(im)
        im.paste(art,((W-art.width)//2,480),art)
        # FLY is fixed; only the leading sound-alike changes.
        font=ImageFont.truetype(str(FONT),140)
        right_x=650
        d.text((right_x,900),'FLY',font=font,fill='#F7F2FC',anchor='lm')
        u=max(0,min(1,(t-.55)/.28))
        u=u*u*(3-2*u)
        a=Image.new('RGBA',(W,H));b=Image.new('RGBA',(W,H))
        ImageDraw.Draw(a).text((right_x-12,900),'I’LL',font=font,fill=(247,242,252,round(255*(1-u))),anchor='rm')
        ImageDraw.Draw(b).text((right_x-12,900),'OWL',font=font,fill=(255,210,139,round(255*u)),anchor='rm')
        im=Image.alpha_composite(im.convert('RGBA'),a);im=Image.alpha_composite(im,b)
        if t>=.85:
            d=ImageDraw.Draw(im);line(d,'owlfly.app',1120,60,'#F7F2FC',True)
        im.convert('RGB').save(folder/f'{i:03}.png')
    end=folder.parent/'end.mp4'
    run('ffmpeg','-v','error','-y','-framerate',FPS,'-i',folder/'%03d.png','-c:v','libx264','-preset','veryfast','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart',end)
    return end
def score(path,duration=24.0,impact=None):
    # Original, understated electronic trailer bed. Not the in-game soundtrack.
    sr=48000;n=int(duration*sr);x=np.zeros(n,dtype=np.float64)
    def tone(start,hz,secs,amp,kind='soft'):
        i=int(start*sr);m=min(n-i,int(secs*sr))
        if m<=0:return
        t=np.arange(m)/sr
        env=np.minimum(t/.012,1)*np.exp(-t*(8 if kind=='beat' else 3))
        if kind=='kick': sig=np.sin(2*np.pi*(52*t+28*(1-np.exp(-30*t))/30))
        else: sig=np.sin(2*np.pi*hz*t)+.15*np.sin(2*np.pi*2*hz*t)
        x[i:i+m]+=amp*env*sig
    for beat in range(48):
        at=beat*.5
        if at<4 or at>=21:continue
        if impact is not None and impact-.08<=at<=impact+1.6:continue
        tone(at,55,.22,.16,'kick')
        if beat%2==0:tone(at,[110,130.81,146.83,98][(beat//4)%4],.46,.10)
        if beat%2==1:tone(at+.06,[329.63,392,440,493.88][(beat//4)%4],.21,.055,'beat')
    if impact is not None:
        tone(impact,76,.22,.20,'kick')
        x[int((impact+.25)*sr):int((impact+1.25)*sr)]*=.12
    # Consistent two-note brand signature during morph; final gentle third note.
    for at,hz in [(21.54,392),(21.82,523.25),(22.12,659.25)]:
        tone(at,hz,.7,.17)
    stereo=np.column_stack((x,x))
    with wave.open(str(path),'wb') as f:
        f.setnchannels(2);f.setsampwidth(2);f.setframerate(sr)
        f.writeframes((np.clip(stereo,-.95,.95)*32767).astype('<i2').tobytes())
def render_one(name,parts,end,raw,folder,final,impact=None):
    # Each part: (image or video path, start seconds or None, duration).
    cmd=['ffmpeg','-hide_banner','-loglevel','error','-y']
    for file,start,dur in parts:
        if start is None:cmd+=['-loop','1','-framerate','30','-t',f'{dur:.3f}','-i',str(file)]
        else:cmd+=['-ss',f'{start:.3f}','-t',f'{dur:.3f}','-i',str(file)]
    cmd+=['-i',str(end)]
    audio=folder/(name+'.wav');score(audio,impact=impact)
    cmd+=['-i',str(audio)]
    n=len(parts)+1
    vf=';'.join(f'[{i}:v]fps=30,scale={W}:{H}:force_original_aspect_ratio=decrease,pad={W}:{H}:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p,setpts=PTS-STARTPTS[v{i}]' for i in range(n))
    vf+=';'+''.join(f'[v{i}]' for i in range(n))+f'concat=n={n}:v=1:a=0[v]'
    dest=final/(name+'.mp4')
    cmd+=['-filter_complex_threads','2','-filter_complex',vf,'-map','[v]','-map',f'{n}:a','-t','24','-c:v','libx264','-preset','veryfast','-crf','19','-threads','2','-pix_fmt','yuv420p','-c:a','aac','-b:a','160k','-movflags','+faststart',str(dest)]
    run(*cmd)
    actual=probe(dest)
    v=next(s for s in actual['streams'] if s['codec_type']=='video')
    a=next(s for s in actual['streams'] if s['codec_type']=='audio')
    dur=float(actual['format']['duration'])
    assert (v['codec_name'],v['width'],v['height'],v['pix_fmt'],v['r_frame_rate'])==('h264',W,H,'yuv420p','30/1'),v
    assert a['codec_name']=='aac' and 23.5<=dur<=24.3,(a,dur)
    # Contact sheet: inspect each cut and reveal without relying on one poster.
    review=folder.parent/'review';review.mkdir(exist_ok=True)
    sheet=Image.new('RGB',(810,960))
    for index,at in enumerate((.5,2.5,5.0,12.0,21.65,23.0)):
        frame=review/(name+'-frame.png')
        run('ffmpeg','-v','error','-y','-ss',at,'-i',dest,'-vf','scale=270:480','-frames:v','1',frame)
        with Image.open(frame) as im:sheet.paste(im,(index%3*270,index//3*480))
    frame.unlink()
    sheet.save(review/(name+'.jpg'),quality=92)
    return {'file':dest.name,'duration':dur,'resolution':f'{W}x{H}','fps':30,'video':'h264','audio':'aac; original trailer bed, no spoken VO or captured game audio','sha256':sha(dest)}
def main():
    p=argparse.ArgumentParser()
    p.add_argument('capture',type=Path)
    p.add_argument('--icon',type=Path,default=Path('store/google-play/icon-512.png'))
    p.add_argument('--only',choices=['famous-last-words','flight-cancelled','airplane-mode','instinct'])
    args=p.parse_args()
    root=args.capture.resolve();raw=root/'gameplay.mp4'
    evidence=json.loads((root/'capture-evidence.json').read_text());m=evidence['marks']
    runtime=float(probe(raw)['format']['duration'])
    folder=root/'edit';folder.mkdir(exist_ok=True)
    final=root/'final';final.mkdir(exist_ok=True)
    end=end_card(folder/'end-frames',args.icon)
    cards={'ill':['I’LL FLY.'],'famous':['I NEVER','SAID WELL.'],'cancel':['ALL FLIGHTS','CANCELLED.'],'all':['ALL OF THEM?'],'mode':['AIRPLANE MODE.'],'minus':['MINUS THE','AIRPLANE.'],'instinct':['FIGHT OR','FLIGHT?']}
    for key,lines in cards.items():title(folder/(key+'.png'),lines,key in ['famous','all','minus','ill'])
    def still(key,dur):return (folder/(key+'.png'),None,dur)
    def footage(start,dur):
        assert start>=0 and start+dur<=runtime+.06,(start,dur,runtime)
        return (raw,start,dur)
    impact_start=max(0,m['go']-.15,m['impact']-2.7)
    impact_len=max(.6,m['impact']+.2-impact_start)
    hero_intro=1.6;hero_punch=1.7;remain=21-hero_intro-impact_len-hero_punch
    flight=min(m['flight']+.3,runtime-18)
    assert runtime>=25 and flight>=0
    cuts={
        'famous-last-words':([still('ill',hero_intro),footage(impact_start,impact_len),still('famous',hero_punch),footage(m['restart'],remain)],hero_intro+impact_len-.20),
        'flight-cancelled':([still('cancel',2.2),still('all',1.3),footage(flight,17.5)],None),
        'airplane-mode':([still('mode',1.5),still('minus',2.0),footage(flight+.35,17.5)],None),
        'instinct':([still('instinct',2.0),still('ill',1.2),footage(flight,17.8)],None),
    }
    result=[]
    for name,(parts,impact) in cuts.items():
        if not args.only or name==args.only:
            result.append(render_one(name,parts,end,raw,folder,final,impact))
    (root/'render-evidence.json').write_text(json.dumps({'capture':evidence,'gameplay_sha256':sha(raw),'clips':result},indent=2)+'\n')
    print(json.dumps(result,indent=2))
if __name__=='__main__':main()
