/**
 * Where each kind of image may live in ImageKit. `verifyImage` enforces that an uploaded file's
 * path starts with the expected folder, so one restaurant can never attach another's files.
 */
export const IMAGE_PURPOSES = Object.freeze({
  restaurant_logo: { scope: "restaurant", folder: (id) => `/dibaieat/restaurants/${id}/logo/` },
  restaurant_cover: { scope: "restaurant", folder: (id) => `/dibaieat/restaurants/${id}/cover/` },
  menu_item: { scope: "restaurant", folder: (id) => `/dibaieat/restaurants/${id}/items/` },
  category: { scope: "admin", folder: () => "/dibaieat/categories/" },
  banner: { scope: "admin", folder: () => "/dibaieat/banners/" },
});

/** Folder prefix (always ends with "/"). */
export function folderFor(purpose, restaurantId) {
  return IMAGE_PURPOSES[purpose].folder(restaurantId);
}
