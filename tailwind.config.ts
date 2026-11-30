import type { Config } from "tailwindcss";
const config: Config = { content:["./src/**/*.{js,ts,jsx,tsx,mdx}"],theme:{extend:{colors:{racing:{navy:"#05091b",blue:"#28b8ff",purple:"#8b5cf6",gold:"#ffc83d",green:"#4bf58a"}},fontFamily:{racing:["Orbitron","sans-serif"],body:["Rajdhani","sans-serif"]}}},plugins:[]};
export default config;
