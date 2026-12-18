import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { type Href, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  BookOpen,
  HeartHandshake,
  ShieldAlert,
  Users,
} from 'lucide-react-native';

interface TeamMember {
  name: string;
  nim: string;
  role: string;
}

const TEAM_MEMBERS: readonly TeamMember[] = [
  {
    name: 'Rio Cahya Ramadhan',
    nim: '2406077',
    role: 'Project Manager & Riset (Ketua Kelompok)',
  },
  {
    name: 'Moch Rasky Putra Softiawan',
    nim: '2406083',
    role: 'Penulis Naskah',
  },
  {
    name: 'Nabil Fawwaz Safaat',
    nim: '2406079',
    role: 'Desainer Grafis / UI',
  },
  {
    name: 'Ficky Malvialudin',
    nim: '2406082',
    role: 'Programmer',
  },
  {
    name: 'Rizki Dzulfikar Al-qatiri',
    nim: '2406118',
    role: 'Audio Engineer',
  },
  {
    name: 'Naupal Nahban',
    nim: '2406119',
    role: 'Animator / Videografer',
  },
];

const HEALTH_REFERENCES = [
  {
    title: 'Kemenkes RI (TOSS TBC)',
    detail:
      'Kementerian Kesehatan Republik Indonesia: Pedoman Nasional Pelayanan Kedokteran Tata Laksana Tuberkulosis serta materi kampanye Temukan Obati Sampai Sembuh (TOSS TBC).',
  },
  {
    title: 'World Health Organization (WHO)',
    detail:
      'Panduan global tata laksana pengobatan Tuberkulosis dan dukungan kepatuhan pasien berbasis pendampingan.',
  },
  {
    title: 'Dinas Kesehatan Kabupaten Garut (Dinkes Garut)',
    detail:
      'Materi edukasi pencegahan penularan, pendampingan PMO, dan layanan rujukan Puskesmas di Kabupaten Garut.',
  },
];

export default function AboutScreen() {
  const router = useRouter();

  function handleBack() {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(auth)/login' as Href);
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={handleBack}
          accessibilityRole="button"
          accessibilityLabel="Kembali ke halaman sebelumnya"
          style={({ pressed }) => [
            styles.backButton,
            pressed && styles.backButtonPressed,
          ]}
        >
          <ArrowLeft size={20} color="#0F766E" />
          <Text style={styles.backButtonText}>Kembali</Text>
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          Tentang & Disclaimer
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroCard}>
          <Text style={styles.heroTag}>ITG Peduli TBC : Kelompok 1</Text>
          <Text style={styles.heroTitle}>
            Tentang Aplikasi & Disclaimer Medis
          </Text>
          <Text style={styles.heroSubtitle}>
            Informasi batasan medis, tim pengembang, referensi kesehatan, serta
            atribusi aset terbuka Pulih.
          </Text>
        </View>

        <View style={styles.disclaimerCard}>
          <View style={styles.sectionHeader}>
            <View style={styles.disclaimerIconBox}>
              <ShieldAlert size={22} color="#FFFFFF" />
            </View>
            <Text style={styles.disclaimerTitle}>Disclaimer Medis</Text>
          </View>
          <Text style={styles.disclaimerBody}>
            Pulih (Pendamping Untuk Literasi dan Informasi Harian) berfungsi sebagai pengingat jadwal minum obat dan
            pencatat kepatuhan harian bagi pasien Tuberkulosis dan Pengawas
            Minum Obat (PMO). Aplikasi ini{' '}
            <Text style={styles.boldText}>
              tidak menghitung, menentukan, atau mengubah dosis obat
            </Text>{' '}
            secara otomatis.
          </Text>
          <Text style={styles.disclaimerSecondary}>
            Seluruh jadwal minum obat dan catatan medis berasal dari input
            dokter atau petugas Puskesmas saat pemeriksaan. Apabila muncul
            keluhan atau efek samping, segera hubungi Puskesmas atau dokter yang
            menangani Anda.
          </Text>
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View style={styles.tealIconBox}>
              <Users size={22} color="#0F766E" />
            </View>
            <View style={styles.sectionHeaderText}>
              <Text style={styles.sectionTitle}>
                Identitas Tim Pengembang (Kelompok 1)
              </Text>
              <Text style={styles.sectionSubtitle}>
                Mata Kuliah Sistem Multimedia: ITG Peduli TBC (Subtema
                Pengobatan)
              </Text>
            </View>
          </View>

          <View style={styles.listGap}>
            {TEAM_MEMBERS.map((member) => (
              <View key={member.nim} style={styles.memberCard}>
                <Text style={styles.memberName}>{member.name}</Text>
                <Text style={styles.memberRole}>
                  NIM {member.nim} : {member.role}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View style={styles.tealIconBox}>
              <BookOpen size={22} color="#0F766E" />
            </View>
            <Text style={styles.sectionTitle}>Referensi Materi Kesehatan</Text>
          </View>

          <View style={styles.listGap}>
            {HEALTH_REFERENCES.map((item) => (
              <View key={item.title} style={styles.referenceCard}>
                <Text style={styles.referenceTitle}>{item.title}</Text>
                <Text style={styles.referenceDetail}>{item.detail}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View style={styles.greenIconBox}>
              <HeartHandshake size={22} color="#15803D" />
            </View>
            <Text style={styles.sectionTitle}>Atribusi Aset & Lisensi</Text>
          </View>

          <View style={styles.listGap}>
            <View style={styles.memberCard}>
              <Text style={styles.memberName}>Karya Orisinal Tim</Text>
              <Text style={styles.attributionBody}>
                Ilustrasi karakter maskot paru-paru 2D, naskah penyemangat bebas
                stigma, rekaman suara Bahasa Indonesia dan Bahasa Sunda, serta
                video edukasi mikro diproduksi oleh Kelompok 1.
              </Text>
            </View>
            <View style={styles.memberCard}>
              <Text style={styles.memberName}>
                Aset Terbuka (Creative Commons & Open Source)
              </Text>
              <Text style={styles.attributionBody}>
                Ikonografi antarmuka menggunakan Lucide Icons (lisensi ISC/MIT)
                serta aset audio dan grafis pendukung menggunakan sumber
                berlisensi Creative Commons sesuai daftar pada Laporan Akhir
                proyek.
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#CBD5E1',
    gap: 12,
  },
  backButton: {
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  backButtonPressed: {
    backgroundColor: '#CCFBF1',
  },
  backButtonText: {
    color: '#0F766E',
    fontSize: 15,
    fontWeight: '700',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'right',
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 16,
    gap: 16,
    paddingBottom: 32,
  },
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 18,
  },
  heroTag: {
    alignSelf: 'flex-start',
    backgroundColor: '#F0FDFA',
    color: '#0F766E',
    fontSize: 13,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    overflow: 'hidden',
  },
  heroTitle: {
    marginTop: 10,
    color: '#0F172A',
    fontSize: 22,
    fontWeight: '800',
    lineHeight: 28,
  },
  heroSubtitle: {
    marginTop: 6,
    color: '#334155',
    fontSize: 15,
    lineHeight: 22,
  },
  disclaimerCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#D97706',
    padding: 18,
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 4,
  },
  sectionHeaderText: {
    flex: 1,
  },
  disclaimerIconBox: {
    backgroundColor: '#D97706',
    borderRadius: 12,
    padding: 10,
  },
  disclaimerTitle: {
    flex: 1,
    color: '#92400E',
    fontSize: 19,
    fontWeight: '800',
  },
  disclaimerBody: {
    color: '#0F172A',
    fontSize: 15,
    lineHeight: 23,
  },
  disclaimerSecondary: {
    color: '#334155',
    fontSize: 15,
    lineHeight: 22,
  },
  boldText: {
    fontWeight: '800',
    color: '#0F172A',
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 18,
    gap: 12,
  },
  tealIconBox: {
    backgroundColor: '#F0FDFA',
    borderRadius: 12,
    padding: 10,
  },
  greenIconBox: {
    backgroundColor: '#F0FDF4',
    borderRadius: 12,
    padding: 10,
  },
  sectionTitle: {
    flexShrink: 1,
    color: '#0F172A',
    fontSize: 18,
    fontWeight: '800',
  },
  sectionSubtitle: {
    marginTop: 2,
    color: '#334155',
    fontSize: 13,
    fontWeight: '500',
  },
  listGap: {
    gap: 10,
  },
  memberCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  memberName: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '700',
  },
  memberRole: {
    marginTop: 2,
    color: '#334155',
    fontSize: 14,
  },
  referenceCard: {
    backgroundColor: '#F0FDFA',
    borderRadius: 14,
    padding: 14,
  },
  referenceTitle: {
    color: '#0F766E',
    fontSize: 16,
    fontWeight: '700',
  },
  referenceDetail: {
    marginTop: 4,
    color: '#334155',
    fontSize: 14,
    lineHeight: 20,
  },
  attributionBody: {
    marginTop: 4,
    color: '#334155',
    fontSize: 14,
    lineHeight: 20,
  },
});
