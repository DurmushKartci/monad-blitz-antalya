# Beceriler

[Roku Project](roku-project/README.md) ortak proje girişidir: yeni proje başlatır ve mevcut projede agent'ı [sözleşmeye](../AGENTS.md) yönlendirir.

İskelet başka beceri taşımaz. Tasarım, hareket, video veya belge üretimi için kullanılan beceriler agent'ın kendi ortamında kuruludur ve orada güncellenir; projeye kopyalanmaz. Bu projenin görsel ve dil kimliği [design/DESIGN.md](../design/DESIGN.md) içindedir ve dışarıdan çağrılan her becerinin önündedir.

**Projeye özel beceri** gerekiyorsa `skills/<ad>/` altına `SKILL.md` ve `README.md` ile eklenir ve bu sayfaya bağlanır. Sağlayıcı keşif girişleri (`.agents/skills`, `.claude/skills`) bu dizinden üretilir, elle düzenlenmez: `python3 scripts/core/roku_project.py sync-skills`; `validate` farkı bildirir.

[Proje](../README.md)

Yönetici ve ilgili görev sahibi bu dizini kapsam açarken veya kaydını güncellerken kullanır; [dosyalama protokolü](../orchestration/protocols/filing.md) yer ve kayıt sınırını belirler.
