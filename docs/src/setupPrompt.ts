// The setup prompt the home page copies for a coding agent. English on purpose: agents read it.
export const SKILLS_COMMAND = 'npx skills add Mini-Sylar/vael-ui-skills'

export const SETUP_PROMPT = `Set up vael-ui (https://vael-ui.dev) in this Vue 3 project.

1. Install the agent skills first, then read the vael-ui skill before writing any code:
   ${SKILLS_COMMAND}
2. Find out which build this app needs before installing anything. It's Vapor if main.ts calls
   createVaporApp, vite.config sets vue({ features: { vapor: true } }), or components use
   <script setup vapor>. Otherwise it's the regular build. In a new project, ask me.
   - Regular build: npm install vael-ui, and import everything from "vael-ui".
   - Vapor build: npm install vael-ui, plus the exact Vue prerelease the vael-ui skill names
     (--save-exact). Keep every import as "vael-ui", never "vael-ui/vapor": add the "vapor"
     export condition to vite.config (resolve.conditions and ssr.resolve.conditions, spreading
     Vite's defaults) and "customConditions": ["vapor"] to tsconfig. Set
     "vueCompilerOptions": { "vapor": true } in tsconfig for vue-tsc, and
     VaelUiResolver({ variant: 'vapor' }) if the app auto-imports components.
   - Nuxt: add "vael-ui/nuxt" to modules, with vaelUi: { variant: 'vapor' } for Vapor.
3. Wrap the app's root in one <ConfigProvider>, which holds the theme, motion and language.
   Mount <Toaster />, <TooltipHost />, <DialogHost /> and <PopoverHost /> once, inside it.
4. Don't import vael-ui/style.css: each component loads its own CSS.
5. Use vael-ui for every button, field, menu and overlay. Style through the ui prop
   and ConfigProvider's theme, never selectors on .ui-* classes.
6. Motion goes through the vael-motion skill, a new look through vael-theme,
   forms through vael-form.

When it builds, show me one page with a Button, a Select and a confirmAction() dialog
so I can check the setup.`
