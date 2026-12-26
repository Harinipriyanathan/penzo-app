/**
 * Profile avatar & role helpers stored cleanly inside MySQL user_settings.chart_preferences
 * (zero schema migration needed; persists across devices and refreshes).
 */

export function getAvatarFromSettings(settings) {
  return settings?.chart_preferences?.avatar_data || null;
}

export function getRoleFromSettings(settings) {
  const role = settings?.chart_preferences?.role_title;
  return role && String(role).trim() ? String(role).trim() : 'Personal Member';
}

/**
 * Resize and compress uploaded image file to a crisp 240x240 JPEG data URL (~15-35 KB).
 */
export function resizeAvatarToDataUrl(file, size = 240) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file (JPG, PNG, or WebP).'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error('Image must be smaller than 5 MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');

        // Center-crop square cover
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function getTimeGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}
