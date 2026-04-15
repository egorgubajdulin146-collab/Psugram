package ru.psu.psugram.api.auth;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserAccountRepository extends JpaRepository<UserAccount, String> {
  Optional<UserAccount> findByPhone(String phone);

  Optional<UserAccount> findByHandle(String handle);

  boolean existsByPhone(String phone);

  boolean existsByHandle(String handle);

  @Query("""
    select u from UserAccount u
    where u.id <> :currentUserId
      and (
        lower(u.displayName) like lower(concat('%', :query, '%'))
        or lower(u.handle) like lower(concat('%', :query, '%'))
        or u.phone like concat('%', :query, '%')
      )
    order by u.displayName asc
  """)
  java.util.List<UserAccount> searchUsers(@Param("currentUserId") String currentUserId, @Param("query") String query);
}
