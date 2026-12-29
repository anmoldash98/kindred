#!/bin/zsh
# Plain iPhone Duo App Preview: straight screen captures, no captions or graphics.
# Folded parts show the outer screen centered at full height; each fold or unfold is a
# short fade between the screens.
set -e
HERE=${0:A:h}
R=$HERE/../duo-raw
OUTDIR=${HERE:h:h}
W=2852; H=2006            # inner screen, landscape
HOLD_A=${HOLD_A:-2.0}     # time on the opened person before unfolding
HOLD_B=${HOLD_B:-2.0}     # time on the last selection before folding
DC=${DC:-3.0}             # folded ending
X=0.35                    # fade at each fold or unfold

D1=$(ffprobe -v error -show_entries format=duration -of csv=p=0 $R/seg1-outer.mov)
D2=$(ffprobe -v error -show_entries format=duration -of csv=p=0 $R/seg2-inner.mov)
DA=$(python3 -I -c "print(round($D1+$HOLD_A,3))")
DB=$(python3 -I -c "print(round($D2+$HOLD_B,3))")
O1=$(python3 -I -c "print(round($DA-$X,3))")
O2=$(python3 -I -c "print(round($DA+$DB-2*$X,3))")

OUTER="scale=-2:${H},pad=${W}:${H}:(ow-iw)/2:0:black,setsar=1"
ffmpeg -v error -y \
  -i $R/seg1-outer.mov -i $R/seg2-inner.mov -i $R/seg3-outer.mov \
  -f lavfi -i anullsrc=r=48000:cl=stereo \
  -filter_complex "
    [0]fps=30,${OUTER},tpad=stop_mode=clone:stop_duration=5,trim=duration=${DA},setpts=PTS-STARTPTS,format=yuv420p,settb=1/30[A];
    [1]fps=30,scale=${W}:${H},setsar=1,tpad=stop_mode=clone:stop_duration=5,trim=duration=${DB},setpts=PTS-STARTPTS,format=yuv420p,settb=1/30[B];
    [2]fps=30,${OUTER},tpad=stop_mode=clone:stop_duration=6,trim=duration=${DC},setpts=PTS-STARTPTS,format=yuv420p,settb=1/30[C];
    [A][B]xfade=transition=fade:duration=${X}:offset=${O1}[AB];
    [AB][C]xfade=transition=fade:duration=${X}:offset=${O2},format=yuv420p[v]" \
  -map "[v]" -map 3:a -shortest \
  -c:v libx264 -preset slow -crf 14 -pix_fmt yuv420p -r 30 \
  -c:a aac -b:a 256k -ar 48000 -movflags +faststart \
  $OUTDIR/kindred-duo-preview-plain-master.mp4

# Upload file: App Store Connect accepts only 1920x886 (19.5:9) previews for iPhone Duo.
ffmpeg -v error -y -i $OUTDIR/kindred-duo-preview-plain-master.mp4 \
  -vf "scale=-2:886:flags=lanczos,pad=1920:886:(ow-iw)/2:0:black,setsar=1" \
  -c:v libx264 -profile:v high -level:v 4.0 -preset slow \
  -b:v 11M -maxrate 12M -bufsize 24M -pix_fmt yuv420p -r 30 \
  -c:a aac -b:a 256k -ar 48000 -ac 2 -movflags +faststart \
  $OUTDIR/kindred-duo-preview-plain-1920x886.mp4

for f in $OUTDIR/kindred-duo-preview-plain-*.mp4; do
  echo "$(basename $f): $(ffprobe -v error -show_entries stream=width,height -show_entries format=duration -of csv=p=0 $f | tr '\n' ' ')"
done
