/** @type {import('tailwindcss').Config} */
export default {
	content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
	darkMode: 'class',
	theme: {
		extend: {
			colors: {
				// Ink printed on the olive sheet. Stamps, rules, and active labels.
				primary: '#1c2118',

				// The whole site is one lit gray-olive sheet. Type is ink, so the light can stay visible.
				'bg-light': '#7a7d70',
				'surface-light': '#6e7266',
				'text-light': '#1c2118',
				'text-muted-light': '#3c4238',

				// Dark mode is the same material, one step deeper.
				'bg-dark': '#3c4038',
				'surface-dark': '#32362f',
				'text-dark': '#f6f3ec',
				'text-muted-dark': '#c9c6ba',
			},
			fontFamily: {
				serif: ['"Instrument Serif"', '"Noto Serif SC"', 'serif'],
				display: ['"Instrument Serif"', '"Noto Serif SC"', 'serif'],
				sans: ['"Inter"', 'system-ui', 'sans-serif'],
			},
		},
	},
	plugins: [
		require('@tailwindcss/typography'),
	],
}
