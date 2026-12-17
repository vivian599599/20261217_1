# Vanilla JavaScript + Vite 작업 규칙

코드 작업 전에 이 문서를 확인한다.

1. HTML, CSS, JavaScript 코드는 각각 별도 파일에 작성한다.
2. 프로젝트 루트에 `index.html`과 `vite.config.js` 등 설정 파일을 두고, 애플리케이션 CSS와 JavaScript는 `src/`에 둔다.
3. JavaScript는 `<script type="module">`로 연결하고 CSS는 JavaScript 진입 파일에서 import하여 Vite 빌드에 포함한다.
4. 외부 JavaScript 라이브러리는 `npm install`로 설치한 뒤 import한다. CDN은 사용하지 않는다.
5. 기존 파일과 설정을 먼저 확인하고 필요한 부분만 수정한다.

## 빌드 및 Netlify 배포

Vite 기본 진입점인 루트의 `index.html`과 기본 출력 폴더인 `dist`를 사용한다.
GitHub 저장소를 Netlify에 연결할 때 다음 값을 사용한다.

- Build command는 `npm run build`
- Publish directory는 `dist`
