export default function InstallButton() {
  if (window.matchMedia('(display-mode: standalone)').matches) return null;
  return <a href="/UniGo.apk" download className="btn btn-warning position-fixed end-0 m-3" style={{ bottom: 70, zIndex: 2000 }}>Download APK</a>;
}
