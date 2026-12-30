/* مساعد استماع تجريبي — محرك محلي بالكامل.
   Kaldi fbank (80 mel, povey, snip_edges=false) + streaming zipformer2 CTC
   (chunk T=61, shift 48) + constrained CTC GOP comparison.
   Mirrors the validated Python test in manarat-voice-model/zipformer-sad-test.
   Audio never leaves the device. */
(function (global) {
  'use strict';

  var BLANK = 250;
  var STATE_SHAPES = {"cached_key_0": {"dims": [256, 1, 128], "type": "float32"}, "cached_nonlin_attn_0": {"dims": [1, 1, 256, 144], "type": "float32"}, "cached_val1_0": {"dims": [256, 1, 48], "type": "float32"}, "cached_val2_0": {"dims": [256, 1, 48], "type": "float32"}, "cached_conv1_0": {"dims": [1, 192, 15], "type": "float32"}, "cached_conv2_0": {"dims": [1, 192, 15], "type": "float32"}, "cached_key_1": {"dims": [256, 1, 128], "type": "float32"}, "cached_nonlin_attn_1": {"dims": [1, 1, 256, 144], "type": "float32"}, "cached_val1_1": {"dims": [256, 1, 48], "type": "float32"}, "cached_val2_1": {"dims": [256, 1, 48], "type": "float32"}, "cached_conv1_1": {"dims": [1, 192, 15], "type": "float32"}, "cached_conv2_1": {"dims": [1, 192, 15], "type": "float32"}, "cached_key_2": {"dims": [128, 1, 128], "type": "float32"}, "cached_nonlin_attn_2": {"dims": [1, 1, 128, 192], "type": "float32"}, "cached_val1_2": {"dims": [128, 1, 48], "type": "float32"}, "cached_val2_2": {"dims": [128, 1, 48], "type": "float32"}, "cached_conv1_2": {"dims": [1, 256, 15], "type": "float32"}, "cached_conv2_2": {"dims": [1, 256, 15], "type": "float32"}, "cached_key_3": {"dims": [128, 1, 128], "type": "float32"}, "cached_nonlin_attn_3": {"dims": [1, 1, 128, 192], "type": "float32"}, "cached_val1_3": {"dims": [128, 1, 48], "type": "float32"}, "cached_val2_3": {"dims": [128, 1, 48], "type": "float32"}, "cached_conv1_3": {"dims": [1, 256, 15], "type": "float32"}, "cached_conv2_3": {"dims": [1, 256, 15], "type": "float32"}, "cached_key_4": {"dims": [64, 1, 128], "type": "float32"}, "cached_nonlin_attn_4": {"dims": [1, 1, 64, 288], "type": "float32"}, "cached_val1_4": {"dims": [64, 1, 48], "type": "float32"}, "cached_val2_4": {"dims": [64, 1, 48], "type": "float32"}, "cached_conv1_4": {"dims": [1, 384, 7], "type": "float32"}, "cached_conv2_4": {"dims": [1, 384, 7], "type": "float32"}, "cached_key_5": {"dims": [64, 1, 128], "type": "float32"}, "cached_nonlin_attn_5": {"dims": [1, 1, 64, 288], "type": "float32"}, "cached_val1_5": {"dims": [64, 1, 48], "type": "float32"}, "cached_val2_5": {"dims": [64, 1, 48], "type": "float32"}, "cached_conv1_5": {"dims": [1, 384, 7], "type": "float32"}, "cached_conv2_5": {"dims": [1, 384, 7], "type": "float32"}, "cached_key_6": {"dims": [64, 1, 128], "type": "float32"}, "cached_nonlin_attn_6": {"dims": [1, 1, 64, 288], "type": "float32"}, "cached_val1_6": {"dims": [64, 1, 48], "type": "float32"}, "cached_val2_6": {"dims": [64, 1, 48], "type": "float32"}, "cached_conv1_6": {"dims": [1, 384, 7], "type": "float32"}, "cached_conv2_6": {"dims": [1, 384, 7], "type": "float32"}, "cached_key_7": {"dims": [32, 1, 256], "type": "float32"}, "cached_nonlin_attn_7": {"dims": [1, 1, 32, 384], "type": "float32"}, "cached_val1_7": {"dims": [32, 1, 96], "type": "float32"}, "cached_val2_7": {"dims": [32, 1, 96], "type": "float32"}, "cached_conv1_7": {"dims": [1, 512, 7], "type": "float32"}, "cached_conv2_7": {"dims": [1, 512, 7], "type": "float32"}, "cached_key_8": {"dims": [32, 1, 256], "type": "float32"}, "cached_nonlin_attn_8": {"dims": [1, 1, 32, 384], "type": "float32"}, "cached_val1_8": {"dims": [32, 1, 96], "type": "float32"}, "cached_val2_8": {"dims": [32, 1, 96], "type": "float32"}, "cached_conv1_8": {"dims": [1, 512, 7], "type": "float32"}, "cached_conv2_8": {"dims": [1, 512, 7], "type": "float32"}, "cached_key_9": {"dims": [32, 1, 256], "type": "float32"}, "cached_nonlin_attn_9": {"dims": [1, 1, 32, 384], "type": "float32"}, "cached_val1_9": {"dims": [32, 1, 96], "type": "float32"}, "cached_val2_9": {"dims": [32, 1, 96], "type": "float32"}, "cached_conv1_9": {"dims": [1, 512, 7], "type": "float32"}, "cached_conv2_9": {"dims": [1, 512, 7], "type": "float32"}, "cached_key_10": {"dims": [32, 1, 256], "type": "float32"}, "cached_nonlin_attn_10": {"dims": [1, 1, 32, 384], "type": "float32"}, "cached_val1_10": {"dims": [32, 1, 96], "type": "float32"}, "cached_val2_10": {"dims": [32, 1, 96], "type": "float32"}, "cached_conv1_10": {"dims": [1, 512, 7], "type": "float32"}, "cached_conv2_10": {"dims": [1, 512, 7], "type": "float32"}, "cached_key_11": {"dims": [64, 1, 128], "type": "float32"}, "cached_nonlin_attn_11": {"dims": [1, 1, 64, 288], "type": "float32"}, "cached_val1_11": {"dims": [64, 1, 48], "type": "float32"}, "cached_val2_11": {"dims": [64, 1, 48], "type": "float32"}, "cached_conv1_11": {"dims": [1, 384, 7], "type": "float32"}, "cached_conv2_11": {"dims": [1, 384, 7], "type": "float32"}, "cached_key_12": {"dims": [64, 1, 128], "type": "float32"}, "cached_nonlin_attn_12": {"dims": [1, 1, 64, 288], "type": "float32"}, "cached_val1_12": {"dims": [64, 1, 48], "type": "float32"}, "cached_val2_12": {"dims": [64, 1, 48], "type": "float32"}, "cached_conv1_12": {"dims": [1, 384, 7], "type": "float32"}, "cached_conv2_12": {"dims": [1, 384, 7], "type": "float32"}, "cached_key_13": {"dims": [64, 1, 128], "type": "float32"}, "cached_nonlin_attn_13": {"dims": [1, 1, 64, 288], "type": "float32"}, "cached_val1_13": {"dims": [64, 1, 48], "type": "float32"}, "cached_val2_13": {"dims": [64, 1, 48], "type": "float32"}, "cached_conv1_13": {"dims": [1, 384, 7], "type": "float32"}, "cached_conv2_13": {"dims": [1, 384, 7], "type": "float32"}, "cached_key_14": {"dims": [128, 1, 128], "type": "float32"}, "cached_nonlin_attn_14": {"dims": [1, 1, 128, 192], "type": "float32"}, "cached_val1_14": {"dims": [128, 1, 48], "type": "float32"}, "cached_val2_14": {"dims": [128, 1, 48], "type": "float32"}, "cached_conv1_14": {"dims": [1, 256, 15], "type": "float32"}, "cached_conv2_14": {"dims": [1, 256, 15], "type": "float32"}, "cached_key_15": {"dims": [128, 1, 128], "type": "float32"}, "cached_nonlin_attn_15": {"dims": [1, 1, 128, 192], "type": "float32"}, "cached_val1_15": {"dims": [128, 1, 48], "type": "float32"}, "cached_val2_15": {"dims": [128, 1, 48], "type": "float32"}, "cached_conv1_15": {"dims": [1, 256, 15], "type": "float32"}, "cached_conv2_15": {"dims": [1, 256, 15], "type": "float32"}, "embed_states": {"dims": [1, 128, 3, 19], "type": "float32"}, "processed_lens": {"dims": [1], "type": "int64"}};
  // Disorder-type classification (disorder-types-test-2026-12-30):
  // length-normalized GOP over competing hypotheses, abstain when the
  // top-two margin < 0.5 per unit (81% type accuracy on decided,
  // 31% abstention on synthetic adult examples; optimistic).
  var TYPE_ABSTAIN_MARGIN = 0.5;

  // ---------- FFT (iterative radix-2) ----------
  function fft(re, im) {
    var n = re.length;
    for (var i = 1, j = 0; i < n; i++) {
      var bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        var tr = re[i]; re[i] = re[j]; re[j] = tr;
        var ti = im[i]; im[i] = im[j]; im[j] = ti;
      }
    }
    for (var len = 2; len <= n; len <<= 1) {
      var ang = -2 * Math.PI / len;
      var wr = Math.cos(ang), wi = Math.sin(ang);
      for (var i2 = 0; i2 < n; i2 += len) {
        var cwr = 1, cwi = 0;
        for (var k = 0; k < len / 2; k++) {
          var ur = re[i2 + k], ui = im[i2 + k];
          var vr = re[i2 + k + len / 2] * cwr - im[i2 + k + len / 2] * cwi;
          var vi = re[i2 + k + len / 2] * cwi + im[i2 + k + len / 2] * cwr;
          re[i2 + k] = ur + vr; im[i2 + k] = ui + vi;
          re[i2 + k + len / 2] = ur - vr; im[i2 + k + len / 2] = ui - vi;
          var nwr = cwr * wr - cwi * wi; cwi = cwr * wi + cwi * wr; cwr = nwr;
        }
      }
    }
  }

  // ---------- Kaldi mel filterbank ----------
  var SR = 16000, FRAME_LEN = 400, FRAME_SHIFT = 160, FFT_SIZE = 512;
  var NUM_BINS = 80, LOW_FREQ = 20, HIGH_FREQ = 7600; // -400 from Nyquist
  var melFilters = null;

  function melScale(f) { return 1127 * Math.log(1 + f / 700); }

  function buildMelFilters() {
    var numFftBins = FFT_SIZE / 2 + 1;
    var melLow = melScale(LOW_FREQ), melHigh = melScale(HIGH_FREQ);
    var melDelta = (melHigh - melLow) / (NUM_BINS + 1);
    var filters = [];
    for (var b = 0; b < NUM_BINS; b++) {
      var leftMel = melLow + b * melDelta;
      var centerMel = melLow + (b + 1) * melDelta;
      var rightMel = melLow + (b + 2) * melDelta;
      var weights = new Float32Array(numFftBins);
      for (var i = 0; i < numFftBins; i++) {
        var freq = i * SR / FFT_SIZE;
        var mel = melScale(freq);
        if (mel > leftMel && mel < rightMel) {
          weights[i] = mel <= centerMel
            ? (mel - leftMel) / (centerMel - leftMel)
            : (rightMel - mel) / (rightMel - centerMel);
        }
      }
      filters.push(weights);
    }
    return filters;
  }

  // samples: Float32Array mono 16kHz in [-1,1] (kaldi expects int16 scale;
  // the Python test fed float samples directly, so we match that exactly).
  function fbank(samples) {
    if (!melFilters) melFilters = buildMelFilters();
    var numFrames = Math.floor((samples.length + FRAME_SHIFT / 2) / FRAME_SHIFT);
    if (numFrames < 1) numFrames = 1;
    var out = new Float32Array(numFrames * NUM_BINS);
    var window = new Float32Array(FRAME_LEN);
    for (var i = 0; i < FRAME_LEN; i++) {
      // povey window: (0.5 - 0.5 cos(2πi/(N-1)))^0.85
      window[i] = Math.pow(0.5 - 0.5 * Math.cos(2 * Math.PI * i / (FRAME_LEN - 1)), 0.85);
    }
    var frame = new Float32Array(FRAME_LEN);
    for (var t = 0; t < numFrames; t++) {
      var center = t * FRAME_SHIFT;
      var start = center - Math.floor(FRAME_LEN / 2) + Math.floor(FRAME_SHIFT / 2); // kaldi snip_edges=false alignment, validated vs kaldi-native-fbank
      var mean = 0;
      for (var j = 0; j < FRAME_LEN; j++) {
        var idx = start + j;
        var v = (idx >= 0 && idx < samples.length) ? samples[idx] : 0;
        frame[j] = v; mean += v;
      }
      mean /= FRAME_LEN; // remove DC offset
      var re = new Float64Array(FFT_SIZE), im = new Float64Array(FFT_SIZE);
      var prev = frame[0] - mean;
      for (var k2 = 0; k2 < FRAME_LEN; k2++) {
        var cur = frame[k2] - mean;
        var emphasized = cur - 0.97 * prev; // preemphasis, first sample vs itself
        if (k2 === 0) emphasized = cur - 0.97 * cur;
        prev = cur;
        re[k2] = emphasized * window[k2];
      }
      fft(re, im);
      var numFftBins = FFT_SIZE / 2 + 1;
      var power = new Float64Array(numFftBins);
      for (var b2 = 0; b2 < numFftBins; b2++) power[b2] = re[b2] * re[b2] + im[b2] * im[b2];
      for (var m = 0; m < NUM_BINS; m++) {
        var w = melFilters[m], sum = 0;
        for (var q = 0; q < numFftBins; q++) if (w[q]) sum += w[q] * power[q];
        out[t * NUM_BINS + m] = Math.log(Math.max(sum, 1e-10)); // kaldi floor: FLT_EPSILON-ish
      }
    }
    return { data: out, frames: numFrames, dim: NUM_BINS };
  }

  // ---------- Streaming zipformer2 CTC via onnxruntime-web ----------
  function createSession(ort, modelBytes) {
    return ort.InferenceSession.create(modelBytes, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all'
    });
  }

  // feats: {data, frames, dim}; returns {data: Float32Array(frames*251), frames, vocab}
  function logProbs(ort, session, feats) {
    var T = 61, SHIFT = 48;
    var padFrames = (T - SHIFT) + SHIFT;
    var total = feats.frames + padFrames;
    var padded = new Float32Array(total * feats.dim);
    padded.set(feats.data);
    var inputNames = session.inputNames.filter(function (n) { return n !== 'x'; });
    var states = {};
    // Shapes come from a probe run metadata embedded in the model export;
    // we read them from session input metadata when available, else from
    // the known sherpa zipformer2-ctc layout filled by the caller.
    return runChunks(ort, session, padded, total, feats.dim, T, SHIFT, inputNames, states);
  }

  function runChunks(ort, session, padded, total, dim, T, SHIFT, stateNames, states) {
    var outs = [];
    var vocab = 251;
    var starts = [];
    for (var s = 0; s + T <= total; s += SHIFT) starts.push(s);
    var chain = Promise.resolve();
    starts.forEach(function (start) {
      chain = chain.then(function () {
        var chunk = padded.slice(start * dim, (start + T) * dim);
        var feeds = { x: new ort.Tensor('float32', chunk, [1, T, dim]) };
        stateNames.forEach(function (name) {
          if (!states[name]) {
            var meta = STATE_SHAPES[name];
            if (!meta) throw new Error('missing state shape for ' + name);
            var size = meta.dims.reduce(function (a, b) { return a * b; }, 1);
            states[name] = meta.type === 'int64'
              ? new ort.Tensor('int64', new BigInt64Array(size), meta.dims)
              : new ort.Tensor('float32', new Float32Array(size), meta.dims);
          }
          feeds[name] = states[name];
        });
        return session.run(feeds).then(function (res) {
          outs.push(res.log_probs.data.slice());
          stateNames.forEach(function (name) { states[name] = res['new_' + name]; });
        });
      });
    });
    return chain.then(function () {
      var frames = outs.reduce(function (a, o) { return a + o.length / vocab; }, 0);
      var data = new Float32Array(frames * vocab);
      var off = 0;
      outs.forEach(function (o) { data.set(o, off); off += o.length; });
      return { data: data, frames: frames, vocab: vocab };
    });
  }

  // ---------- Constrained CTC GOP ----------
  function ctcLogProb(lp, seqIds) {
    var T = lp.frames, V = lp.vocab;
    var ext = [BLANK];
    seqIds.forEach(function (s) { ext.push(s, BLANK); });
    var S = ext.length;
    var NEG = -Infinity;
    var alpha = new Float64Array(T * S).fill(NEG);
    alpha[0] = lp.data[BLANK];
    if (S > 1) alpha[1] = lp.data[ext[1]];
    for (var t = 1; t < T; t++) {
      for (var s = 0; s < S; s++) {
        var cand = [alpha[(t - 1) * S + s]];
        if (s > 0) cand.push(alpha[(t - 1) * S + s - 1]);
        if (s > 1 && ext[s] !== BLANK && ext[s] !== ext[s - 2]) cand.push(alpha[(t - 1) * S + s - 2]);
        var m = Math.max.apply(null, cand);
        if (m > NEG) {
          var sum = 0;
          cand.forEach(function (c) { sum += Math.exp(c - m); });
          alpha[t * S + s] = m + Math.log(sum) + lp.data[t * V + ext[s]];
        }
      }
    }
    var last = S > 1 ? [alpha[(T - 1) * S + S - 1], alpha[(T - 1) * S + S - 2]] : [alpha[(T - 1) * S]];
    var mm = Math.max.apply(null, last);
    var ss = 0;
    last.forEach(function (c) { ss += Math.exp(c - mm); });
    return mm + Math.log(ss);
  }

  // Competing-hypothesis disorder-type classification.
  // hypotheses: [{type, subLetter?, units}] with type in
  // correct|substitution|deletion|addition|metathesis.
  // Score = CTC log-prob per phoneme unit (length-normalized GOP).
  // Distortion is never asserted: when no hypothesis wins confidently
  // the result is 'unclear' (possible distortion or unclear recording).
  function classify(lp, hypotheses) {
    var scored = hypotheses.map(function (h) {
      return { type: h.type, subLetter: h.subLetter || null,
               score: ctcLogProb(lp, h.units) / h.units.length };
    }).sort(function (a, b) { return b.score - a.score; });
    var margin = scored[0].score - scored[1].score;
    if (margin < TYPE_ABSTAIN_MARGIN) {
      return { type: 'unclear', subLetter: null, margin: margin, scored: scored };
    }
    return { type: scored[0].type, subLetter: scored[0].subLetter, margin: margin, scored: scored };
  }

  global.ListeningEngine = {
    BLANK: BLANK,
    TYPE_ABSTAIN_MARGIN: TYPE_ABSTAIN_MARGIN,
    fbank: fbank,
    createSession: createSession,
    logProbs: logProbs,
    ctcLogProb: ctcLogProb,
    classify: classify
  };
})(typeof window !== 'undefined' ? window : globalThis);
