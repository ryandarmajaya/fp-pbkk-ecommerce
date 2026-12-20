import { Html, Head, Main, NextScript } from "next/document";
import { THEME_SCRIPT } from "@/lib/theme";

export default function Document() {
  return (
    <Html lang="id">
      <Head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
