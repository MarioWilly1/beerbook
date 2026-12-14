import { supabase } from "./supabase";

// Antes, la petición de beers_new (useBeers.js) no arrancaba hasta que
// Dashboard montaba, y Dashboard no monta hasta que NativeApp.jsx resuelve
// sesión + perfil (NativeApp.jsx: gate de auth) — las dos peticiones salían
// en cascada, no en paralelo, aunque beers_new no depende del perfil para
// nada (lectura pública, RLS allow_anon_read). Importar este módulo arranca
// el fetch del catálogo en el mismo instante en que el bundle nativo carga,
// en paralelo con useAuth()/useProfile(). useBeers.js reutiliza esta misma
// promesa en su primer fetch en vez de disparar una petición redundante.
let preloadPromise = null;

export const getPreloadedBeers = () => {
  if (!preloadPromise) {
    preloadPromise = supabase
      .from("beers_new")
      .select("*")
      .order("nombre", { ascending: true })
      .then(({ data, error }) => {
        if (error) throw error;
        return data || [];
      });
  }
  return preloadPromise;
};

// Dispara el fetch con solo importar el módulo — ver NativeApp.jsx.
getPreloadedBeers();
