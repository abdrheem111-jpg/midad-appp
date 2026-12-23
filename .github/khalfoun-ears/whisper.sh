#!/bin/bash
# whisper.cpp 1.8.2 as Khalfoun runs it (same words of context), one model over all the clips
set -e
model=$1; kind=$2; extra=$3
rev=5359861c739e955e79d9a303bcbc70fb988958b1
curl -sSL -o m.bin "https://huggingface.co/ggerganov/whisper.cpp/resolve/$rev/$model"
ls -la m.bin
prompt='افتح، دور لي عن، اكتب، ذكرني، كم الساعة، شغل يوتيوب.'
args=(); for f in clips/$kind/*.wav; do args+=(-f "$f"); done
t0=$(date +%s)
if [ "$extra" = "noprompt" ]; then
  ./whisper.cpp/build/bin/whisper-cli -m m.bin -l ar -nt -np -otxt -t 4 "${args[@]}" > /dev/null 2>err.txt || tail -5 err.txt
else
  ./whisper.cpp/build/bin/whisper-cli -m m.bin -l ar -nt -np -otxt -t 4 --prompt "$prompt" "${args[@]}" > /dev/null 2>err.txt || tail -5 err.txt
fi
t1=$(date +%s)
echo "SECONDS $model $kind $((t1-t0))"
for f in clips/$kind/*.wav; do n=$(basename $f .wav); python3 -c "import json,sys; print('HYP '+json.dumps({'e':sys.argv[1],'k':sys.argv[2],'n':int(sys.argv[3]),'t':' '.join(open(sys.argv[4],encoding='utf8').read().split())},ensure_ascii=False))" "$model$extra" $kind $n $f.txt; done
