# Default sprite style

Arcade 32-bit uses the Mentos Geyser art direction for new discoveries and rerolls. The sprite prompt describes the subject, camera, light, silhouette and material edges. Each request stays independent so unrelated discoveries do not inherit the bottle or candy.

## Original artwork

The five transparent PNGs in `public/arcade` are 512×512 display assets. New standard discoveries with an exact match use this artwork without a generation request. Local saves, profile artwork, manual edits and rerolls still take priority. Shiny artwork has its own cache.

To put one of these originals on a previously saved item, open Sprites, select Arcade 32-bit and choose **Preview original art (free)**. Use **Apply style** to save or **Cancel** to leave the existing artwork intact.

## Generated artwork

The client removes the background at 512px before fitting the subject to a 192×192 transparent grid. It sharpens small details, groups colours into a 96-colour palette and adds dark plum ink to bright edges. If the PNG exceeds the inline save limit, it uses 128×128. Existing saved sprites keep their bytes and all other styles retain their sizing. The provider, daily allowance and number of requests per generation remain unchanged.
