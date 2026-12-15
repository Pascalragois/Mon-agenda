import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

/**
 * Page web : déclarée en français et protégée de la traduction automatique.
 * Une page marquée « en » pousse Chrome à la traduire ; le traducteur réécrit
 * alors le texte de la page et React plante (« removeChild … not a child »).
 */
export default function Racine({ children }: PropsWithChildren) {
  const { bodyAttributes, bodyNodes, htmlAttributes, headNodes } = useServerDocumentContext();
  return (
    <html {...htmlAttributes} lang="fr" translate="no">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <meta name="google" content="notranslate" />
        <ScrollViewStyleReset />
        {headNodes}
      </head>
      <body {...bodyAttributes} className="notranslate">
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
