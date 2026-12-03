export const CLAVE_PREFERENCIAS = "margube:preferencias";

/** Script que aplica el tema guardado antes del primer pintado (se inserta en <head>) */
export const SCRIPT_TEMA = `(function(){try{var p=JSON.parse(localStorage.getItem("${CLAVE_PREFERENCIAS}")||"{}");var t=p.tema||"sistema";if(t==="sistema")t=matchMedia("(prefers-color-scheme: dark)").matches?"oscuro":"claro";document.documentElement.dataset.theme=t==="oscuro"?"dark":"light"}catch(e){}})()`;
