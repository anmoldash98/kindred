#!/bin/zsh
# Builds the iPhone Duo App Preview from the three raw simulator segments.
#   seg1-outer.mov  folded: home, then a person opens
#   seg2-inner.mov  unfolded: side-by-side list and details
#   seg3-outer.mov  folded again: the selected person stays on screen
set -e
HERE=${0:A:h}
cd $HERE
source ./layout.env
R=$HERE/../duo-raw
OUTDIR=/Users/anmoldash98/Desktop/workspace/kindred/marketing/app-preview-duo
mkdir -p $OUTDIR

HOLD_A=${HOLD_A:-2.0}   # time on the opened person before unfolding
HOLD_B=${HOLD_B:-2.0}   # time on the last selection before folding
DC=${DC:-3.4}           # closing card length
X=0.7                   # crossfade length

D1=$(ffprobe -v error -show_entries format=duration -of csv=p=0 $R/seg1-outer.mov)
D2=$(ffprobe -v error -show_entries format=duration -of csv=p=0 $R/seg2-inner.mov)
DA=$(python3 -I -c "print(round($D1+$HOLD_A,3))")
DB=$(python3 -I -c "print(round($D2+$HOLD_B,3))")
O1=$(python3 -I -c "print(round($DA-$X,3))")
O2=$(python3 -I -c "print(round($DA+$DB-2*$X,3))")

ffmpeg -v error -y \
  -loop 1 -framerate 30 -t ${DA} -i card-a.png \
  -i $R/seg1-outer.mov \
  -loop 1 -framerate 30 -i mask.png \
  -i $R/seg2-inner.mov \
  -loop 1 -framerate 30 -t ${DC} -i card-c.png \
  -i $R/seg3-outer.mov \
  -f lavfi -i anullsrc=r=48000:cl=stereo \
  -filter_complex "
    [2]format=gray,split=2[m1][m2];
    [1]fps=30,scale=${PW}:${PH},setsar=1,tpad=stop_mode=clone:stop_duration=5,trim=duration=${DA},setpts=PTS-STARTPTS,format=rgba[p1];
    [p1][m1]alphamerge[p1a];
    [0]format=rgba[bga];
    [bga][p1a]overlay=${PX}:${PY}:shortest=1,format=yuv420p,setsar=1,settb=1/30[A];
    [3]fps=30,scale=${W}:${H},setsar=1,tpad=stop_mode=clone:stop_duration=5,trim=duration=${DB},setpts=PTS-STARTPTS,format=yuv420p,settb=1/30[B];
    [5]fps=30,scale=${PW}:${PH},setsar=1,tpad=stop_mode=clone:stop_duration=6,trim=duration=${DC},setpts=PTS-STARTPTS,format=rgba[p3];
    [p3][m2]alphamerge[p3a];
    [4]format=rgba[bgc];
    [bgc][p3a]overlay=${PX}:${PY}:shortest=1,format=yuv420p,setsar=1,settb=1/30[C];
    [A][B]xfade=transition=fade:duration=${X}:offset=${O1}[AB];
    [AB][C]xfade=transition=fade:duration=${X}:offset=${O2},format=yuv420p[v]" \
  -map "[v]" -map 6:a -shortest \
  -c:v libx264 -preset slow -crf 14 -pix_fmt yuv420p -r 30 \
  -c:a aac -b:a 256k -ar 48000 -movflags +faststart \
  $OUTDIR/kindred-duo-preview-master.mp4

# Upload file: H.264 High@4.0, 30fps, ~11 Mbps, stereo AAC 256k (App Store preview limits).
# 1600x1126 keeps the inner screen's aspect and fits Level 4.0's frame-size cap.
ffmpeg -v error -y -i $OUTDIR/kindred-duo-preview-master.mp4 \
  -vf "scale=1600:1126:flags=lanczos,setsar=1" \
  -c:v libx264 -profile:v high -level:v 4.0 -preset slow \
  -b:v 11M -maxrate 12M -bufsize 24M -pix_fmt yuv420p -r 30 \
  -c:a aac -b:a 256k -ar 48000 -ac 2 -movflags +faststart \
  $OUTDIR/kindred-duo-preview-1600x1126.mp4

for f in $OUTDIR/*.mp4; do
  echo "$(basename $f): $(ffprobe -v error -show_entries stream=width,height,profile,level -show_entries format=duration,size -of csv=p=0 $f | tr '\n' ' ')"
done
