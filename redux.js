// réduction d'échantillonnage : chaque valeur est tenue pendant « pas » échantillons (1 = sans effet)
registerProcessor('redux', class extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'pas', defaultValue: 1, minValue: 1, maxValue: 40 }]; }
  constructor() { super(); this.count = 0; this.held = [0, 0]; }
  process([input], [output], { pas }) {
    for (let i = 0; i < output[0].length; i++) {
      if (++this.count >= pas[0]) { this.count -= pas[0]; this.held = output.map((_, c) => (input[c] || input[0] || [])[i] || 0); }
      output.forEach((o, c) => o[i] = this.held[c]);
    }
    return true;
  }
});
