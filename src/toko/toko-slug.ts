// Path landing yang dipakai route customer; toko tidak boleh memakai slug ini.
export const RESERVED_TOKO_SLUGS = ['masuk', 'pesanan', 'keranjang', 'profil', 'checkout', 'search', 'category', 'login', 'register', 'verify', 'dashboard'];

type SlugLookup = {
  toko: { findUnique(args: { where: { slug: string } }): Promise<{ id: number } | null> };
};

export async function generateTokoSlug(prisma: SlugLookup, namaToko: string, excludeId?: number) {
  const base = namaToko.toLowerCase().replace(/\s/g, '-');
  const isTaken = async (slug: string) => {
    if (RESERVED_TOKO_SLUGS.includes(slug)) return true;
    const found = await prisma.toko.findUnique({ where: { slug } });
    return !!found && found.id !== excludeId;
  };

  let slug = base;
  let count = 1;
  while (await isTaken(slug)) {
    count++;
    slug = `${base}-${count}`;
  }
  return slug;
}
