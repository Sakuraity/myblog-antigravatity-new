/** @type {import('tailwindcss').Config} */
export default {
	content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
	darkMode: 'class',
	theme: {
		extend: {
			colors: {
				// Cream mark on the olive field. Used for stamps and active labels.
				primary: '#f4f0e6',

				// The whole site sits on the same gray-olive atmosphere.
				'bg-light': '#6a7064',
				'surface-light': '#5c6256',
				'text-light': '#f4f0e6',
				'text-muted-light': '#d5d2c6',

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
