import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

const SEASONS = [
  { name: "Shishira", tint: "#9eb6bd" },
  { name: "Vasanta", tint: "#a7b992" },
  { name: "Grishma", tint: "#c6a367" },
  { name: "Varsha", tint: "#729c8f" },
  { name: "Sharad", tint: "#c49a63" },
  { name: "Hemanta", tint: "#b77e6d" },
];

const TAU = Math.PI * 2;
const STEP = TAU / SEASONS.length;

function particlePositions(count) {
  const values = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const angle = i * 2.399963229728653;
    const radius = 2.15 + ((i * 17) % 31) / 100;
    values[i * 3] = Math.cos(angle) * radius;
    values[i * 3 + 1] = Math.sin(angle) * radius;
    values[i * 3 + 2] = (((i * 13) % 19) - 9) / 35;
  }
  return values;
}

function rainPositions(count) {
  const values = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    values[i * 3] = (((i * 37) % count) / Math.max(count - 1, 1) - 0.5) * 4.6;
    values[i * 3 + 1] = (((i * 23) % count) / Math.max(count - 1, 1) - 0.5) * 4.6;
    values[i * 3 + 2] = 0.06 + ((i * 11) % 13) / 100;
  }
  return values;
}

const MIST_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const MIST_FRAGMENT = `
  precision highp float;
  uniform float uTime;
  uniform float uDensity;
  uniform vec3 uColor;
  varying vec2 vUv;
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < 4; i++) {
      value += amplitude * noise(p);
      p *= 2.0;
      amplitude *= 0.5;
    }
    return value;
  }
  void main() {
    vec2 p = vUv;
    float cloud = fbm(vec2(p.x * 4.0 + uTime * 0.018, p.y * 2.1 - uTime * 0.009));
    float edge = 1.0 - smoothstep(0.25, 0.78, length((p - 0.5) * vec2(1.0, 0.78)));
    float veil = smoothstep(0.43, 0.82, cloud) * edge * uDensity * 0.34;
    gl_FragColor = vec4(uColor, veil);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function SeasonalWheel({ activeIndex, pointerRef, particleCount, weather }) {
  const tilt = useRef();
  const segments = useRef();
  const particles = useRef();
  const rainPoints = useRef();
  const rainGeometry = useRef();
  const rainMaterial = useRef();
  const keyLight = useRef();
  const mistMaterial = useRef();
  const points = useMemo(() => particlePositions(particleCount), [particleCount]);
  const rain = useMemo(() => rainPositions(particleCount), [particleCount]);
  const transitions = useRef({ temperature: 0.5, humidity: 0.08, rainfall: 0, wind: 0 });
  const coolLight = useMemo(() => new THREE.Color("#c7dfe3"), []);
  const warmLight = useMemo(() => new THREE.Color("#f1c47f"), []);
  const mistUniforms = useMemo(() => ({
    uTime: { value: 0 },
    uDensity: { value: 0.08 },
    uColor: { value: new THREE.Color("#afc0b6") },
  }), []);
  const selectedAngle = -((activeIndex + 0.5) * STEP) + Math.PI / 2;

  useFrame((state, delta) => {
    const frame = Math.min(delta, 0.05);
    const measures = transitions.current;
    const temperature = weather?.temperature_c;
    const humidity = weather?.humidity_percent;
    const precipitation = weather?.precipitation_mm;
    const windSpeed = weather?.wind_speed_kmh;
    const targetTemperature = Number.isFinite(temperature) ? THREE.MathUtils.clamp((temperature + 10) / 55, 0, 1) : 0.5;
    const targetHumidity = Number.isFinite(humidity) ? THREE.MathUtils.clamp(humidity / 100, 0, 1) : 0.08;
    const targetRainfall = Number.isFinite(precipitation) ? THREE.MathUtils.clamp(precipitation / 3, 0, 1) : 0;
    const targetWind = Number.isFinite(windSpeed) ? THREE.MathUtils.clamp(windSpeed / 80, 0, 1) : 0;
    measures.temperature = THREE.MathUtils.damp(measures.temperature, targetTemperature, 1.2, frame);
    measures.humidity = THREE.MathUtils.damp(measures.humidity, targetHumidity, 1.1, frame);
    measures.rainfall = THREE.MathUtils.damp(measures.rainfall, targetRainfall, 1.8, frame);
    measures.wind = THREE.MathUtils.damp(measures.wind, targetWind, 1.4, frame);
    if (keyLight.current) keyLight.current.color.lerpColors(coolLight, warmLight, measures.temperature);
    if (mistMaterial.current) {
      mistMaterial.current.uniforms.uDensity.value = measures.humidity;
      mistMaterial.current.uniforms.uTime.value += frame;
    }
    if (particles.current) {
      particles.current.position.x += frame * measures.wind * 0.26;
      if (particles.current.position.x > 0.32) particles.current.position.x = -0.32;
    }
    if (rainGeometry.current && rainMaterial.current && rainPoints.current) {
      const drawn = Math.round(particleCount * measures.rainfall);
      rainGeometry.current.setDrawRange(0, drawn);
      rainMaterial.current.opacity = THREE.MathUtils.damp(rainMaterial.current.opacity, drawn ? 0.72 : 0, 2.2, frame);
      rainPoints.current.visible = drawn > 0 || rainMaterial.current.opacity > 0.015;
      if (drawn > 0) {
        const attribute = rainGeometry.current.attributes.position;
        const positions = attribute.array;
        const fallRate = 0.28 + measures.wind * 0.72;
        for (let i = 0; i < drawn; i += 1) {
          const offset = i * 3;
          positions[offset] += frame * measures.wind * 0.26;
          positions[offset + 1] -= frame * fallRate;
          if (positions[offset] > 2.35) positions[offset] = -2.35;
          if (positions[offset + 1] < -2.35) {
            positions[offset + 1] = 2.35;
            positions[offset] = (((i * 37) % particleCount) / Math.max(particleCount - 1, 1) - 0.5) * 4.6;
          }
        }
        attribute.needsUpdate = true;
      }
    }
    if (tilt.current) {
      const pointer = pointerRef.current;
      tilt.current.rotation.x = THREE.MathUtils.damp(tilt.current.rotation.x, 0.18 - pointer.y * 0.12, 4, frame);
      tilt.current.rotation.y = THREE.MathUtils.damp(tilt.current.rotation.y, pointer.x * 0.12, 4, frame);
    }
    if (segments.current) {
      const target = selectedAngle + Math.sin(state.clock.elapsedTime * 0.16) * 0.035;
      segments.current.rotation.z = THREE.MathUtils.damp(segments.current.rotation.z, target, 3.5, frame);
      segments.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.12) * 0.045;
    }
    if (particles.current) particles.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.12) * 0.025;
  });

  return (
    <group ref={tilt}>
      <pointLight ref={keyLight} position={[3.4, 4, 4]} intensity={2.4} color="#f5e8c5" distance={12} />
      <group ref={segments}>
        {SEASONS.map((season, index) => {
          const active = index === activeIndex;
          return (
            <mesh key={season.name} position={[0, 0, active ? 0.025 : 0]}>
              <ringGeometry args={[1.38, 1.93, 56, 1, index * STEP + 0.012, STEP - 0.024]} />
              <meshPhysicalMaterial
                color={season.tint}
                emissive={season.tint}
                emissiveIntensity={active ? 0.2 : 0.015}
                metalness={0.5}
                roughness={active ? 0.28 : 0.42}
                clearcoat={0.65}
                transparent
                opacity={active ? 0.72 : 0.4}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
          );
        })}
        <mesh>
          <torusGeometry args={[2.02, 0.018, 10, 144]} />
          <meshStandardMaterial color="#b8924a" metalness={0.82} roughness={0.27} />
        </mesh>
        <mesh>
          <torusGeometry args={[1.32, 0.012, 8, 120]} />
          <meshStandardMaterial color="#d1b776" metalness={0.78} roughness={0.3} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0.08, 0.04]}>
          <torusGeometry args={[1.72, 0.012, 8, 120]} />
          <meshStandardMaterial color="#9f864e" metalness={0.76} roughness={0.35} />
        </mesh>
        <mesh rotation={[0.32, Math.PI / 2, -0.18]}>
          <torusGeometry args={[1.68, 0.01, 8, 120]} />
          <meshStandardMaterial color="#d0b778" metalness={0.78} roughness={0.32} />
        </mesh>
        {SEASONS.map((season, index) => {
          const angle = index * STEP;
          return (
            <mesh
              key={`${season.name}-index`}
              position={[Math.cos(angle) * 1.65, Math.sin(angle) * 1.65, 0.035]}
              rotation={[0, 0, angle]}
            >
              <boxGeometry args={[0.52, 0.009, 0.012]} />
              <meshStandardMaterial color="#c0a66a" metalness={0.74} roughness={0.35} />
            </mesh>
          );
        })}
        <mesh>
          <sphereGeometry args={[0.31, 36, 24]} />
          <meshPhysicalMaterial color="#d4c192" metalness={0.65} roughness={0.24} clearcoat={0.8} />
        </mesh>
        <mesh>
          <torusGeometry args={[0.39, 0.012, 8, 80]} />
          <meshStandardMaterial color="#b8924a" metalness={0.82} roughness={0.25} />
        </mesh>
      </group>
      <mesh position={[0, 0, -0.54]}>
        <planeGeometry args={[5.2, 5.2]} />
        <shaderMaterial
          ref={mistMaterial}
          uniforms={mistUniforms}
          vertexShader={MIST_VERTEX}
          fragmentShader={MIST_FRAGMENT}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <points ref={particles}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[points, 3]} />
        </bufferGeometry>
        <pointsMaterial color="#e4d7b2" size={0.018} sizeAttenuation transparent opacity={0.48} depthWrite={false} />
      </points>
      <points ref={rainPoints} position={[0, 0, 0.13]} visible={false}>
        <bufferGeometry ref={rainGeometry}>
          <bufferAttribute attach="attributes-position" args={[rain, 3]} />
        </bufferGeometry>
        <pointsMaterial ref={rainMaterial} color="#c9d8d8" size={0.022} sizeAttenuation transparent opacity={0} depthWrite={false} />
      </points>
    </group>
  );
}

export default function RituChakra({ activeIndex, pointerRef, particleCount = 40, weather }) {
  return (
    <Canvas
      aria-hidden="true"
      dpr={[1, 2]}
      camera={{ position: [0, 0, 5.6], fov: 39 }}
      gl={{ alpha: true, antialias: true, powerPreference: "low-power", stencil: false }}
      frameloop="always"
    >
      <ambientLight intensity={1.15} color="#dce5d8" />
      <pointLight position={[-3, -1.5, 2]} intensity={1.25} color="#86a996" distance={8} />
      <pointLight
        position={[Math.cos((activeIndex + 0.5) * STEP) * 1.5, Math.sin((activeIndex + 0.5) * STEP) * 1.5, 1.5]}
        intensity={0.48}
        color={SEASONS[activeIndex]?.tint || "#b8924a"}
        distance={3.5}
      />
      <group>
        <SeasonalWheel activeIndex={activeIndex} pointerRef={pointerRef} particleCount={particleCount} weather={weather} />
      </group>
    </Canvas>
  );
}
