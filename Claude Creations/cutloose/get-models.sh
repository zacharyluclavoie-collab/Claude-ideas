#!/bin/sh
# Fetches the free models and engine that are not kept in git. Run once, inside this folder.
set -e
H=https://huggingface.co/onnx-community/whisper-base_timestamped/resolve/main/onnx; T=$(mktemp -d)
curl -fL -o $T/enc $H/encoder_model_quantized.onnx
curl -fL -o $T/dec $H/decoder_model_merged_quantized.onnx
curl -fL -o $T/faces https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx
curl -fL $(curl -fsL https://registry.npmjs.org/onnxruntime-web/1.31.0-dev.20260914-8d85527a0 | sed 's/.*"tarball":"\([^"]*\)".*/\1/') | tar xz -C $T package/dist/ort-wasm-simd-threaded.wasm
curl -fL $(curl -fsL https://registry.npmjs.org/@huggingface%2ftransformers/4.3.2 | sed 's/.*"tarball":"\([^"]*\)".*/\1/') | tar xz -C $T package/dist/transformers.web.min.js
sed -E 's#from ?"onnxruntime-(web/webgpu|web|common)"#from"./ort.mjs"#g' $T/package/dist/transformers.web.min.js | grep -v sourceMappingURL > lib/transformers.mjs
split -b 24000000 -d -a 1 $T/enc $T/encoder-; split -b 24000000 -d -a 1 $T/dec $T/decoder-
cp $T/encoder-0 model/encoder-0.bin; cp $T/decoder-0 model/decoder-0.bin; cp $T/decoder-1 model/decoder-1.bin; cp $T/decoder-2 model/decoder-2.bin; cp $T/faces model/faces.bin; cp $T/package/dist/ort-wasm-simd-threaded.wasm lib/
rm -r $T; echo Done
