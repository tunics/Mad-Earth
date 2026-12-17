// DSP from tunics/ChatGpt MadEarth-Engine-Lab.html @ 9612b1c.
// Standalone AudioWorklet module. No external requests, DOM, samples or physics.
// Pulses, exhaust delay, resonant body, aspiration and transient envelopes.
const BANK = [1, .6, .74, 1, .57, .98, 1, .56];
class Motor {
    constructor(sr) {
        this.power = .07;
        this.s = sr;
        this.r = 850;
        this.f = 1;
        this.k = 0;
        this.j = 0;
        this.a = this.b = this.n = this.h = this.w = this.z = this.e = this.t = this.cl = this.pop = this.dc = this.l = this.p = this.g = this.head = 0;
        this.buf = new Float32Array(8192);
        this.id = -1;
    }
    set(id) {
        this.id = id;
        let [count, f1, f2, f3, ms] = [[4, 122, 315, 880, 6.8], [6, 105, 280, 680, 8], [8, 83, 196, 510, 10.6], [4, 175, 465, 1260, 4.3], [6, 75, 226, 1380, 12]][id];
        this.count = count;
        this.delay = Math.round(ms * this.s / 1000);
        let res = (hz, bw) => {
            let q = Math.exp(-Math.PI * bw / this.s), a = 2 * q * Math.cos(6.283185 * hz / this.s), b = q * q, x = 0, y = 0, z = 0;
            return u => { let o = a * x - b * y + (1 - q) * (u - z); z = u; y = x; x = o; return o; };
        };
        this.low = res(f1, 85);
        this.mid = res(f2, 170);
        this.top = res(f3, 430);
        this.air = res(2450, 1750);
    }
    run(out, c, add = false) {
        let { id, rpm, load, boost, sc, twin, flutter, turbo, pipe, cam, intake, vol, limit, fx } = c;
        if (this.id !== id)
            this.set(id);
        let s = this.s, rot = id === 3, diesel = id === 4, bank = id === 2, ring = this.buf, sin = Math.sin, R = Math.random, decay = Math.exp(-1 / (s * (diesel ? .0028 : rot ? .0011 : .00185))), fade = Math.exp(-1 / (s * .19)), short = Math.exp(-1 / (s * .026)), D = this.delay;
        for (let i = 0; i < out.length; i++) {
            this.r += (rpm - this.r) * 55 / s;
            this.l += (load - this.l) * 75 / s;
            this.p += (boost - this.p) * 40 / s;
            this.g += (vol - this.g) * 50 / s;
            let r = this.r, l = this.l, p = this.p, u = r / limit, noise = R() * 2 - 1;
            this.t += 1 / s;
            this.f += r * this.count / (120 * s) * (1 + this.j);
            if (this.f >= 1) {
                this.f -= 1;
                this.k = (this.k + 1) % this.count;
                let rough = (1 - Math.min(1, u * 3)) * (cam ? .22 : bank ? .11 : .045);
                this.j = (R() - .5) * (.011 + rough) + (rot ? .004 : 0);
                let amp = (.9 + R() * .2 + rough * (R() - .5) * 3) * (r > limit * .987 && sin(this.t * 105) > -.2 ? .08 : 1);
                if (bank)
                    amp *= BANK[this.k];
                if (rot && u < .22 && this.k === 1)
                    amp *= .26;
                this.a += amp;
                this.e = amp;
            }
            this.a *= decay;
            this.b += (this.a - this.b) * Math.min(.85, (rot ? 10500 : bank ? 4100 : 6600) / s);
            this.e *= short * decay;
            let pulse = this.b * (1 + noise * (.1 + pipe * .075 + l * .18)) + (diesel ? .48 : rot ? .22 : .08) * noise * this.e;
            let pos = this.head, tail = ring[(pos - D) & 8191], echo = ring[(pos - Math.round(D * 1.67)) & 8191];
            ring[pos] = pulse + .31 * tail - .16 * echo;
            this.head = (pos + 1) & 8191;
            let x = pulse + tail * .52 - echo * .33;
            let body = this.low(x) * 3.4 + this.mid(x) * (1.65 + pipe * .35) + this.top(x) * (.4 + pipe * .46 + l * .7 + (diesel ? 1.2 : 0)) + x * .13;
            this.h += (noise - this.h) * .09;
            let air = this.air(noise), motor = body * (.56 + l * .84 + u * .23) + this.h * (.045 + l * .16) * (intake ? 2 : 1);
            this.w = (this.w + 6.283185 * (370 + 2150 * p) / s) % 6.283185;
            this.z = (this.z + 6.283185 * r * 12 / 60 / s) % 6.283185;
            let hiss = turbo ? p * (.058 * sin(this.w) + .08 * air + (twin ? .037 * sin(this.w * 2 + this.t * 70) : 0)) : 0;
            if (sc)
                hiss += (.017 + .13 * u) * (.45 + .55 * l) * (sin(this.z) + .36 * sin(2 * this.z));
            let valve = this.n * (flutter ? Math.pow(.5 + .5 * sin(68 * this.t + this.n * 11), 3) * 2 : 1);
            let effects = hiss + valve * (air * .88 + this.h * .45) + this.cl * (noise * .25 + .32 * sin(this.t * 1480)) + this.pop * (noise * .32 + .58 * sin(this.t * 610));
            this.n *= fade;
            this.cl *= short;
            this.pop *= short;
            this.power += (motor * motor - this.power) * 19 / s;
            let raw = motor * (.69 + pipe * .14) / Math.sqrt(.14 + this.power) + effects * fx;
            this.dc += (raw - this.dc) * 155 / s;
            out[i] = (add ? out[i] : 0) + this.g * .92 * Math.tanh(raw - this.dc);
        }
    }
}
class MadEarthMotor extends AudioWorkletProcessor {
    constructor() {
        super();
        this.current = null;
        this.tail = null;
        this.port.onmessage = ({ data }) => {
            if (this.current && this.current.id !== data?.id) {
                this.tail = this.current;
                this.tail.controls.vol = 0;
                this.current = null;
            }
            if (!data)
                return;
            if (!this.current) {
                const motor = new Motor(sampleRate);
                motor.set(data.controls.id);
                motor.r = data.controls.rpm;
                motor.l = data.controls.load;
                motor.p = data.controls.boost;
                this.current = { id: data.id, motor, controls: data.controls };
            }
            const voice = this.current;
            voice.controls = data.controls;
            if (data.valve)
                voice.motor.n = data.valve;
            if (data.shift)
                voice.motor.cl = .8;
            if (data.pop)
                voice.motor.pop = data.pop;
            // Release a stale voice if rendering stops in a background tab.
            this.expiry = currentTime + .45;
        };
    }
    process(_inputs, outputs) {
        const out = outputs[0][0];
        if (this.current && currentTime > this.expiry) {
            this.tail = this.current;
            this.tail.controls.vol = 0;
            this.current = null;
        }
        if (this.current)
            this.current.motor.run(out, this.current.controls);
        if (this.tail) {
            this.tail.motor.run(out, this.tail.controls, !!this.current);
            if (this.tail.motor.g < .0001)
                this.tail = null;
        }
        return true;
    }
}
registerProcessor('mad-earth-motor', MadEarthMotor);
